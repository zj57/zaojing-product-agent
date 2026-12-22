import http from 'node:http';
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { getApiKey } from './lib/secrets.mjs';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const DATA = path.join(ROOT, '.local');
const BASE = 'https://api.dify.ai/v1';
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '127.0.0.1';
const RATIOS = ['1:1','3:4','4:3','2:3','3:2','16:9','9:16'];
const SCENES = ['两种都要','纯商品展示场景','人机交互场景'];
const jobs = new Map();
const listeners = new Map();
const runtime = new Map();
await mkdir(path.join(DATA, 'jobs'), { recursive: true, mode: 0o700 });
await mkdir(path.join(DATA, 'images'), { recursive: true, mode: 0o700 });
for (const file of await readdir(path.join(DATA, 'jobs'))) {
  if (!file.endsWith('.json')) continue;
  try {
    const job = JSON.parse(await readFile(path.join(DATA, 'jobs', file), 'utf8'));
    if (job.status === 'running') { job.status = 'error'; job.error = '本地服务曾重启，任务已中断。请重新生成。'; }
    jobs.set(job.id, job);
  } catch { /* Ignore incomplete records. */ }
}
const safeError = error => String(error?.message || error || '请求失败').replace(/app-[A-Za-z0-9_-]+/g, '[已隐藏]').replace(/Bearer\s+\S+/gi, 'Bearer [已隐藏]').slice(0, 700);
function view(job) { const { owner, answer, lastNodeError, ...data } = job; return data; }
async function save(job) {
  await writeFile(path.join(DATA, 'jobs', `${job.id}.json`), JSON.stringify(job), { mode: 0o600 });
}
function emit(job) {
  const payload = `data: ${JSON.stringify(view(job))}\n\n`;
  for (const response of listeners.get(job.id) || []) response.write(payload);
}
function step(job, label, detail) {
  job.stage = label;
  job.detail = detail;
  if (job.steps.at(-1)?.label !== label) job.steps.push({ label, at: Date.now() });
  emit(job);
}
async function dify(endpoint, options = {}) {
  const key = await getApiKey();
  const response = await fetch(`${BASE}${endpoint}`, { ...options, headers: { ...options.headers, Authorization: `Bearer ${key}` } });
  if (!response.ok) {
    let message;
    try { const data = await response.json(); message = data.message || data.code; } catch { message = response.statusText; }
    const prefix = response.status === 401 ? 'Dify 密钥无效' : response.status === 429 ? 'Dify 请求过于频繁，请稍后再试' : `Dify 请求失败（${response.status}）`;
    throw new Error(`${prefix}：${safeError(message)}`);
  }
  return response;
}
function imageURLs(value, result = new Set(), hint = false) {
  if (!value) return result;
  if (typeof value === 'string') {
    for (const match of value.matchAll(/!\[[^\]]*\]\(<?([^\s)>]+)>?(?:\s+"[^"]*")?\)/g)) result.add(match[1]);
    for (const match of value.matchAll(/<img\b[^>]*\bsrc=["']([^"']+)["']/gi)) result.add(match[1]);
    if (hint && /^(https?:\/\/|\/files\/)/.test(value.trim()) && !/[\r\n]/.test(value.trim())) result.add(value.trim());
    for (const match of value.matchAll(/https?:\/\/[^\s"'<>\)\]]+\.(?:png|jpg|jpeg|webp|avif)(?:\?[^\s"'<>\)\]]*)?/gi)) result.add(match[0]);
    if (/^[\[{]/.test(value.trim())) { try { imageURLs(JSON.parse(value), result, hint); } catch {} }
  } else if (Array.isArray(value)) {
    value.forEach(item => imageURLs(item, result, hint));
  } else if (typeof value === 'object') {
    const isImage = value.type === 'image' || String(value.mime_type || value.mimeType || '').startsWith('image/');
    for (const [key, item] of Object.entries(value)) {
      if (['inputs', 'usage', 'prompt', 'request', 'headers', 'product_image'].includes(key)) continue;
      imageURLs(item, result, isImage && ['url','remote_url'].includes(key) || /^(images?|image_urls?|image_url|files|result_urls?)$/i.test(key));
    }
  }
  return result;
}
function privateIP(ip) {
  if (ip.includes(':')) return !/^2[0-9a-f]{3}:/i.test(ip);
  const [a,b] = ip.split('.').map(Number);
  return a === 0 || a === 10 || a === 127 || a === 169 && b === 254 || a === 172 && b >= 16 && b <= 31 || a === 192 && b === 168 || a === 100 && b >= 64 && b <= 127 || a >= 224;
}
async function fetchImage(raw, signal) {
  let url = new URL(raw.replace(/&amp;/g, '&'), 'https://api.dify.ai');
  for (let i = 0; i < 5; i++) {
    if (url.protocol !== 'https:' || url.username || url.password || url.port && url.port !== '443') throw new Error('图片链接必须使用公开 HTTPS 地址');
    const addresses = await lookup(url.hostname, { all: true });
    if (!addresses.length || addresses.some(item => privateIP(item.address))) throw new Error('图片链接地址不受支持');
    const headers = {};
    if (url.hostname === 'api.dify.ai') headers.Authorization = `Bearer ${await getApiKey()}`;
    const response = await fetch(url, { headers, signal, redirect: 'manual' });
    if ([301,302,303,307,308].includes(response.status)) { url = new URL(response.headers.get('location'), url); await response.body?.cancel(); continue; }
    if (!response.ok) throw new Error(`图片下载失败（${response.status}）`);
    const type = response.headers.get('content-type')?.split(';')[0];
    const extensions = { 'image/png':'png','image/jpeg':'jpg','image/webp':'webp','image/avif':'avif','image/gif':'gif' };
    if (!extensions[type]) { await response.body?.cancel(); throw new Error('生成结果没有返回可用的图片文件'); }
    let size = 0; const chunks = [];
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > 25 * 1024 * 1024) throw new Error('生成图片超过 25 MB');
      chunks.push(chunk);
    }
    return { data: Buffer.concat(chunks), extension: extensions[type], type };
  }
  throw new Error('图片链接重定向过多');
}
async function runJob(job, file) {
  const controller = new AbortController();
  runtime.set(job.id, { controller });
  const timeout = setTimeout(() => controller.abort(new Error('生成超过 8 分钟，请重试。')), 8 * 60 * 1000);
  const candidates = new Set();
  let workflowStarted = false, workflowFinished = false, messageEnded = false;
  try {
    step(job, '上传商品图', '正在安全上传处理后的商品图');
    const form = new FormData(); form.append('file', file, 'product.jpg'); form.append('user', job.owner);
    const upload = await (await dify('/files/upload', { method:'POST', body:form, signal:controller.signal })).json();
    const reference = { type:'image', transfer_method:'local_file', upload_file_id:upload.id };
    step(job, '分析商品', '正在识别商品特征，构思适合的展示场景');
    const query = `请基于上传的商品图生成 ${job.count} 张商品场景图，比例 ${job.ratio}，场景类型：${job.scene}。保持商品外观、结构、颜色与品牌细节一致。${job.scene === '两种都要' ? '同时包含纯商品展示与人物使用商品的场景；总数严格等于指定数量。' : ''}${job.prompt ? `补充要求：${job.prompt}` : ''} 请返回实际生成图片的链接或图片文件，不能只返回提示词。`;
    const response = await dify('/chat-messages', { method:'POST', headers:{'Content-Type':'application/json'}, signal:controller.signal, body:JSON.stringify({ inputs:{product_image:reference,ratio:job.ratio,scene:job.scene,count:job.count}, query, user:job.owner, response_mode:'streaming', auto_generate_name:false }) });
    let buffer = ''; const decoder = new TextDecoder();
    function event(data) {
      if (data.task_id) runtime.get(job.id).taskId = data.task_id;
      if (data.conversation_id) job.conversationId = data.conversation_id;
      if (data.workflow_run_id) job.workflowRunId = data.workflow_run_id;
      const node = data.data || {};
      if (data.event === 'error') throw new Error(safeError(data.message || data.code));
      if (data.event === 'workflow_started') workflowStarted = true;
      if (data.event === 'node_started') {
        const title = String(node.title || '处理商品图').slice(0, 100);
        const label = /看图|识别|识商品|分析商品/.test(title) ? '分析商品' : /image|图像|生图|绘图|生成.*图|flux|imagen|gemini|图生图/i.test(title) || node.node_type === 'tool' ? '生成场景图' : /llm|parameter-extractor/.test(node.node_type) ? '构思场景' : job.stage;
        step(job, label, `当前步骤：${title}`);
      }
      if (data.event === 'node_finished') {
        if (node.status === 'failed' && node.error) job.lastNodeError = safeError(node.error);
        if (node.node_type === 'tool') imageURLs(node.outputs, candidates);
      }
      if (data.event === 'message' || data.event === 'agent_message') { job.answer = (job.answer + (data.answer || '')).slice(0, 200000); }
      if (data.event === 'message_replace') job.answer = String(data.answer || '').slice(0, 200000);
      if (data.event === 'message_file' && data.type === 'image' && data.belongs_to !== 'user' && data.url) candidates.add(data.url);
      if (data.event === 'message_end') { messageEnded = true; imageURLs(data.metadata?.files, candidates); }
      if (data.event === 'workflow_finished') {
        workflowFinished = true;
        if (node.status !== 'succeeded') throw new Error(safeError(node.error || job.lastNodeError || 'Dify 工作流未成功完成'));
        imageURLs(node.outputs, candidates);
      }
      if (data.event === 'workflow_paused' || data.event === 'human_input_required') throw new Error('Dify 流程需要人工确认，请调整 Chatflow 后重新生成。');
    }
    function parseFrame(frame) {
      const lines = frame.split('\n').filter(line => line.startsWith('data:')).map(line => line.slice(5).trimStart()).join('\n');
      if (!lines || lines === '[DONE]') return;
      let data; try { data = JSON.parse(lines); } catch { throw new Error('Dify 返回了无法解析的流式数据'); }
      event(data);
    }
    for await (const chunk of response.body) {
      buffer += decoder.decode(chunk, { stream:true }).replace(/\r/g, '');
      let end;
      while ((end = buffer.indexOf('\n\n')) !== -1) { parseFrame(buffer.slice(0,end)); buffer = buffer.slice(end + 2); }
      if (buffer.length > 2 * 1024 * 1024) throw new Error('Dify 返回数据过大');
    }
    buffer += decoder.decode(); if (buffer.trim()) parseFrame(buffer);
    if (workflowStarted ? !workflowFinished : !messageEnded) throw new Error('与 Dify 的连接提前断开，请检查 Dify 运行记录后重试。');
    imageURLs(job.answer, candidates);
    if (!candidates.size) throw new Error(job.lastNodeError || 'Dify 已结束，但没有返回图片。请检查应用的图片生成节点及回复输出。');
    step(job, '整理生成结果', '正在保存原图，稍后即可预览和下载');
    const failures = [];
    for (const url of [...candidates].slice(0, 16)) {
      controller.signal.throwIfAborted();
      if (job.images.length >= job.count) break;
      try {
        const result = await fetchImage(url, controller.signal);
        const name = `${job.id}-${job.images.length + 1}.${result.extension}`;
        await writeFile(path.join(DATA,'images',name),result.data,{mode:0o600});
        job.images.push({ id:name, url:`/api/images/${name}`, download:`/api/images/${name}?download=1`, type:result.type });
        emit(job);
      } catch (error) { failures.push(safeError(error)); }
    }
    controller.signal.throwIfAborted();
    if (!job.images.length) throw new Error(`未能保存生成图片：${failures[0] || '没有可下载的结果'}`);
    job.status = 'done';
    job.warning = job.images.length < job.count ? `本次 Dify 返回了 ${job.images.length}/${job.count} 张可用图片。${failures[0] || ''}` : '';
    step(job,'生成完成',`已生成 ${job.images.length} 张商品场景图`);
  } catch (error) {
    job.status = controller.signal.aborted && job.cancelled ? 'cancelled' : 'error';
    job.error = job.cancelled ? '已停止本次生成。' : safeError(controller.signal.reason || error);
    if (/fetch failed/i.test(job.error)) job.error = '连接 Dify 或图片服务失败，请检查网络后重试。';
    emit(job);
  } finally {
    clearTimeout(timeout); runtime.delete(job.id); job.finishedAt = Date.now();
    delete job.lastNodeError;
    delete job.answer;
    await save(job); emit(job);
    for (const response of listeners.get(job.id) || []) response.end();
    listeners.delete(job.id);
  }
}
function json(response,status,value) { response.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}); response.end(JSON.stringify(value)); }
function user(request,response) {
  const cookie = (request.headers.cookie || '').match(/(?:^|;\s*)studio_user=([a-f0-9-]{36})(?:;|$)/)?.[1];
  if (cookie) return cookie;
  const id = randomUUID(); response.setHeader('Set-Cookie',`studio_user=${id}; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000`); return id;
}
async function body(request, limit) {
  let size = 0; const chunks = [];
  for await (const chunk of request) { size += chunk.length; if (size > limit) throw Object.assign(new Error('上传文件超过 3 MB，请重新选择图片。'),{status:413}); chunks.push(chunk); }
  return Buffer.concat(chunks);
}
const staticFiles = new Map([['/','index.html'],['/app.js','app.js'],['/styles.css','styles.css'],['/vendor/heic-to.js','vendor/heic-to.js']]);
const server = http.createServer(async (request,response) => {
  response.setHeader('X-Content-Type-Options','nosniff');
  response.setHeader('Referrer-Policy','same-origin');
  response.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
  try {
    const origin = `http://${request.headers.host}`;
    if (!['127.0.0.1','localhost','[::1]'].includes(new URL(origin).hostname)) return json(response,403,{error:'仅支持本机访问'});
    const url = new URL(request.url,origin);
    if (request.method === 'POST' && request.headers.origin !== origin) return json(response,403,{error:'请求来源无效，请刷新页面'});
    const owner = user(request,response);
    const match = url.pathname.match(/^\/api\/jobs\/([a-f0-9-]{36})(?:\/(events|cancel))?$/);
    if (request.method === 'GET' && url.pathname === '/api/config') {
      let configured = true; try { await getApiKey(); } catch { configured = false; }
      return json(response,200,{configured,ratios:RATIOS,scenes:SCENES,maxFileBytes:3000000});
    }
    if (request.method === 'GET' && url.pathname === '/api/jobs') return json(response,200,[...jobs.values()].filter(j=>j.owner===owner).sort((a,b)=>a.createdAt-b.createdAt).slice(-30).map(view));
    if (request.method === 'POST' && url.pathname === '/api/jobs') {
      const payload = await body(request, 3150000);
      const form = await new Request(`${origin}/api/jobs`,{method:'POST',headers:{'Content-Type':request.headers['content-type'] || ''},body:payload}).formData();
      const file = form.get('image'), ratio = form.get('ratio'), scene = form.get('scene'), count = Number(form.get('count')), prompt = String(form.get('prompt') || '').trim();
      if (!(file instanceof File) || !file.size || file.size > 3000000 || !['image/jpeg','image/png','image/webp'].includes(file.type)) return json(response,400,{error:'请上传处理后不超过 3 MB 的 JPG、PNG 或 WebP 图片'});
      if (!RATIOS.includes(ratio) || !SCENES.includes(scene) || !Number.isInteger(count) || count < 1 || count > 4 || prompt.length > 1200) return json(response,400,{error:'生成参数无效，请检查尺寸、场景和数量'});
      // Reserve a slot synchronously after both async reads. Two uploads can finish together.
      const activeJobs = [...jobs.values()].filter(j => j.status === 'running');
      if (activeJobs.some(j => j.owner === owner)) return json(response,409,{error:'请先等待当前生成完成'});
      if (activeJobs.length >= 3) return json(response,429,{error:'当前生成任务较多，请稍后重试'});
      const job = { id:randomUUID(),owner,ratio,scene,count,prompt,createdAt:Date.now(),status:'running',stage:'准备上传',detail:'正在准备商品图',steps:[],images:[],answer:'' };
      jobs.set(job.id,job);
      try { await save(job); }
      catch (error) { jobs.delete(job.id); throw error; }
      json(response,202,view(job));
      void runJob(job,file).catch(error=>console.error('Job persistence failure:',safeError(error)));
      return;
    }
    if (match) {
      const job = jobs.get(match[1]); if (!job || job.owner !== owner) return json(response,404,{error:'任务不存在'});
      if (request.method === 'GET' && match[2] === 'events') {
        response.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-cache, no-transform','Connection':'keep-alive','X-Accel-Buffering':'no'});
        response.write(`data: ${JSON.stringify(view(job))}\n\n`);
        if (job.status !== 'running') return response.end();
        const set = listeners.get(job.id) || new Set(); set.add(response); listeners.set(job.id,set);
        const heartbeat = setInterval(()=>response.write(': keep-alive\n\n'),15000);
        response.on('close',()=>{clearInterval(heartbeat);set.delete(response);}); return;
      }
      if (request.method === 'POST' && match[2] === 'cancel') {
        const active = runtime.get(job.id);
        if (active) {
          job.cancelled = true;
          if (active.taskId) void dify(`/chat-messages/${active.taskId}/stop`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({user:owner}),signal:AbortSignal.timeout(15000)}).catch(()=>{});
          active.controller.abort(new Error('已停止本次生成。'));
        }
        return json(response,200,{ok:true});
      }
      if (request.method === 'GET' && !match[2]) return json(response,200,view(job));
    }
    const imageMatch = url.pathname.match(/^\/api\/images\/([a-f0-9-]{36}-[1-4]\.(?:png|jpg|webp|avif|gif))$/);
    if (request.method === 'GET' && imageMatch) {
      const name = imageMatch[1];
      const job = [...jobs.values()].find(j=>j.owner===owner&&j.images.some(i=>i.id===name));
      if (!job) return json(response,404,{error:'图片不存在'});
      const metadata = job.images.find(i=>i.id===name);
      const data = await readFile(path.join(DATA,'images',name));
      response.writeHead(200,{'Content-Type':metadata.type,'Cache-Control':'private, max-age=86400',...(url.searchParams.has('download')?{'Content-Disposition':`attachment; filename="product-${name}"`}:{})}); return response.end(data);
    }
    if (request.method === 'GET' && url.pathname === '/sample.avif') {
      response.writeHead(200,{'Content-Type':'image/avif'}); return response.end(await readFile(path.join(ROOT,'product-image-variations-usecase-gallery.avif')));
    }
    if (request.method === 'GET' && staticFiles.has(url.pathname)) {
      const name = staticFiles.get(url.pathname); const extension = path.extname(name);
      response.writeHead(200,{'Content-Type':{'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8'}[extension],'Cache-Control':'no-cache'});
      return response.end(await readFile(path.join(ROOT,'public',name)));
    }
    return json(response,404,{error:'未找到页面'});
  } catch (error) {
    if (!response.headersSent) json(response,error.status || 500,{error:safeError(error)}); else response.end();
  }
});
server.requestTimeout = 60000;
server.listen(PORT,HOST,()=>console.log(`Product Studio ready: http://${HOST}:${PORT}`));
