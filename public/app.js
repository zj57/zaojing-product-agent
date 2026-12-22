const $ = selector => document.querySelector(selector);
const form = $('#composer'), fileInput = $('#file-input'), promptInput = $('#prompt');
const chat = $('#chat'), welcome = $('#welcome');
let selected = null, previewURL = null, compressing = false, running = false, uploadVersion = 0, configured = false;
let hiddenBefore = 0;
let submitting = false;
try { hiddenBefore = Number(sessionStorage.getItem('studio-hidden-before')) || 0; }
catch { /* History still works for the current page without browser storage. */ }
function hideBefore(time) {
  hiddenBefore = time;
  try { sessionStorage.setItem('studio-hidden-before', String(time)); } catch {}
}
const jobs = new Map(), streams = new Map(), cards = new Map();
const escape = text => String(text ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function toast(message,error=false) { const el=$('#toast');el.textContent=message;el.classList.toggle('error',error);el.hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.hidden=true,error?7000:3500); }
function controls() {
  running = submitting || [...jobs.values()].some(job=>job.status==='running');
  $('#generate').disabled = compressing || running || !configured;
  $('#generate-label').textContent = compressing?'处理图片':submitting?'提交中':running?'生成中':'生成';
  for(const selector of ['#ratio','#scene','#count','#upload','#remove-image']) $(selector).disabled = running || compressing;
  promptInput.disabled = running;
}
function formatBytes(size) { return size>=1000000?`${(size/1000000).toFixed(2)} MB`:`${Math.max(1,Math.round(size/1000))} KB`; }
async function decodeImage(file) {
  try { return await createImageBitmap(file,{imageOrientation:'from-image'}); }
  catch {
    const url=URL.createObjectURL(file);
    try { const img=new Image();img.src=url;await img.decode();return img; }
    catch {
      if (/hei[cf]/i.test(file.type+file.name)) {
        $('#upload-hint').textContent='正在浏览器中转换 iPhone 照片…';
        try {
          const { heicTo } = await import('/vendor/heic-to.js');
          const jpeg = await heicTo({ blob:file, type:'image/jpeg', quality:.94 });
          return await createImageBitmap(jpeg);
        } catch { throw new Error('HEIC 照片转换失败，请尝试另一张照片，或从相册导出为 JPEG。'); }
      }
      throw new Error('无法读取这张图片，请尝试 JPG、PNG、WebP 或 AVIF 格式。');
    }
    finally { URL.revokeObjectURL(url); }
  }
}
async function compressImage(file) {
  if(file.size>50*1024*1024) throw new Error('图片超过 50 MB，请先缩小图片后上传。');
  const image=await decodeImage(file);
  const width=image.width||image.naturalWidth,height=image.height||image.naturalHeight;
  if(!width||!height) throw new Error('图片尺寸无效，请重新上传。');
  const canvas=document.createElement('canvas'),context=canvas.getContext('2d');
  let scale=Math.min(1,2560/Math.max(width,height)),quality=.91,blob;
  try {
    for(let attempt=0;attempt<16;attempt++) {
      canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));
      context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(image,0,0,canvas.width,canvas.height);
      blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
      if(!blob) throw new Error('浏览器无法处理这张图片，请更换一张后重试。');
      if(blob.size<=3000000) return new File([blob],'product.jpg',{type:'image/jpeg'});
      if(quality>.65) quality-=.1;else scale*=.8;
    }
    throw new Error('无法将图片压缩到 3 MB 内，请更换图片。');
  } finally { image.close?.();canvas.width=canvas.height=1; }
}
async function selectFile(file) {
  if(!file||running) return;
  const version=++uploadVersion;compressing=true;controls();$('#upload-hint').textContent='正在浏览器中处理图片，请稍候…';
  try {
    if(!file.type.startsWith('image/')&&!/\.(jpe?g|png|webp|avif|heic|heif)$/i.test(file.name)) throw new Error('请选择一张商品图片。');
    const compressed=await compressImage(file);
    if(version!==uploadVersion) return;
    selected=compressed;if(previewURL) URL.revokeObjectURL(previewURL);previewURL=URL.createObjectURL(compressed);
    $('#preview-image').src=previewURL;$('#upload-preview').hidden=false;$('#upload').hidden=true;
    $('#upload-hint').textContent=`已就绪 · ${formatBytes(file.size)} → ${formatBytes(compressed.size)} · 小于 3 MB`;
    $('#upload-hint').classList.add('ready');
  } catch(error) { if(version===uploadVersion){toast(error.message,true);$('#upload-hint').textContent=selected?'已保留此前选择的商品图':'点击上传或拖入商品图 · 大图自动压缩至 3 MB 内';} }
  finally { if(version===uploadVersion){compressing=false;controls();}fileInput.value=''; }
}
$('#upload').addEventListener('click',()=>fileInput.click());
fileInput.addEventListener('change',()=>selectFile(fileInput.files[0]));
$('#remove-image').addEventListener('click',()=>{
  uploadVersion++;selected=null;if(previewURL) URL.revokeObjectURL(previewURL);previewURL=null;
  $('#upload-preview').hidden=true;$('#upload').hidden=false;$('#upload-hint').classList.remove('ready');$('#upload-hint').textContent='点击上传或拖入商品图 · 大图自动压缩至 3 MB 内';
});
let dragDepth=0;
form.addEventListener('dragenter',event=>{event.preventDefault();dragDepth++;form.classList.add('drag-over');});
form.addEventListener('dragover',event=>event.preventDefault());
form.addEventListener('dragleave',()=>{if(--dragDepth<=0)form.classList.remove('drag-over');});
form.addEventListener('drop',event=>{event.preventDefault();dragDepth=0;form.classList.remove('drag-over');if(event.dataTransfer.files.length>1)toast('每次使用一张商品图，已选择第一张。');selectFile(event.dataTransfer.files[0]);});
promptInput.addEventListener('paste',event=>{const file=[...event.clipboardData.items].find(i=>i.type.startsWith('image/'))?.getAsFile();if(file){event.preventDefault();selectFile(file);}});
$('#sample').addEventListener('click',async()=>{
  if(running)return toast('请等待当前生成完成。');
  try { const response=await fetch('/sample.avif');if(!response.ok)throw new Error('本地商品素材读取失败');await selectFile(new File([await response.blob()],'sample.avif',{type:'image/avif'}));promptInput.focus(); }
  catch(error){toast(error.message,true);}
});
document.querySelectorAll('[data-scene]').forEach(button=>button.addEventListener('click',()=>{
  if(running)return toast('请等待当前生成完成。');
  $('#scene').value=button.dataset.scene;promptInput.value=button.dataset.prompt;promptInput.focus();
}));
function render(job) {
  jobs.set(job.id,job);
  if(job.createdAt<hiddenBefore && job.status!=='running')return controls();
  welcome.hidden=true;
  let card=cards.get(job.id);
  if(!card){card=document.createElement('article');card.className='job';card.dataset.job=job.id;chat.append(card);cards.set(job.id,card);}
  const date=new Date(job.createdAt).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'});
  const title=job.prompt||'请为这张商品图，创造新的场景。';
  let content='';
  if(job.status==='running') {
    const stages=['上传商品图','分析商品','构思场景','生成场景图','整理生成结果'];
    const current=stages.indexOf(job.stage);
    content=`<p class="assistant-text">收到，正在为你的商品构思新的画面。</p><div class="progress-card"><div class="progress-top"><span class="spinner" aria-hidden="true"></span><strong class="progress-title">${escape(job.stage)}</strong><span class="elapsed" data-start="${job.createdAt}"></span></div><p class="progress-detail" role="status">${escape(job.detail)}</p><div class="steps">${stages.map((stage,i)=>`<span class="step ${i<current?'complete':i===current?'current':''}"><span>${i<current?'✓':i===current?'◉':'○'}</span>${stage}</span>`).join('')}</div><div class="progress-bottom"><span>通常需要 1–2 分钟，可以留在这里，也可以稍后回来</span><button class="cancel-button" data-cancel="${job.id}">停止</button></div></div>`;
  } else if(job.status==='done') {
    const duration=Math.round(((job.finishedAt||Date.now())-job.createdAt)/1000);
    content=`<p class="assistant-text">${job.images.length} 张新画面，准备好了。让你的商品，在不同场景里被看见。</p>${imageWall(job)}${job.warning?`<p class="warning">${escape(job.warning)}</p>`:''}<div class="result-note"><span>✦ ${escape(job.ratio)} · ${escape(job.scene)} · 用时 ${duration} 秒</span><button class="reuse-button" data-reuse="${job.id}">调整后再生成</button></div>`;
  } else {
    content=`<div class="error-card"><p>${escape(job.error||'生成未能完成，请重试。')}</p><button data-reuse="${job.id}">调整后重试</button></div>${job.images.length?imageWall(job):''}`;
  }
  card.innerHTML=`<div class="user-message"><p>${escape(title)}</p><div class="user-settings">商品图已上传 · ${escape(job.ratio)} · ${escape(job.scene)} · ${job.count} 张</div></div><div class="assistant-heading"><span class="agent-icon">✳</span><strong>造景</strong><time>${date}</time></div><div class="assistant-content">${content}</div>`;
  controls();updateTimers();
  if (!$('#records').hidden) filterHistory();
}
function imageWall(job) {
  return `<div class="image-wall">${job.images.map((image,i)=>`<figure class="image-card"><button class="image-preview" data-preview="${escape(image.url)}" data-download="${escape(image.download)}" aria-label="放大第 ${i+1} 张生成图片" style="aspect-ratio:${job.ratio.replace(':','/')}"><img src="${escape(image.url)}" alt="商品场景图 ${i+1}" loading="lazy"/></button><figcaption class="image-caption"><span>场景 ${String(i+1).padStart(2,'0')}</span><a class="image-download" href="${escape(image.download)}" download><svg viewBox="0 0 24 24"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg>下载原图</a></figcaption></figure>`).join('')}</div>`;
}
function connect(job) {
  if(job.status!=='running'||streams.has(job.id))return;
  const stream=new EventSource(`/api/jobs/${job.id}/events`);streams.set(job.id,stream);
  stream.onmessage=event=>{
    const state=JSON.parse(event.data);render(state);
    if(state.status!=='running'){stream.close();streams.delete(job.id);if(state.status==='done')toast(`已生成 ${state.images.length} 张图片。`);}
  };
  stream.onerror=()=>{if(stream.readyState===EventSource.CLOSED)streams.delete(job.id);else{const card=cards.get(job.id);const detail=card?.querySelector('.progress-detail');if(detail)detail.textContent='连接暂时中断，正在重新连接；服务端会继续生成。';}};
}
form.addEventListener('submit',async event=>{
  event.preventDefault();if(!configured||running||compressing)return;
  if(!selected){toast('先上传一张商品图，就可以开始了。');fileInput.click();return;}
  const data=new FormData();data.append('image',selected);data.append('ratio',$('#ratio').value);data.append('scene',$('#scene').value);data.append('count',$('#count').value);data.append('prompt',promptInput.value.trim());
  submitting=true;
  controls();
  try {
    const response=await fetch('/api/jobs',{method:'POST',body:data});const job=await response.json();if(!response.ok)throw new Error(job.error||'提交失败');
    $('#records').hidden=true;
    for (const card of cards.values()) card.hidden=false;
    render(job);connect(job);requestAnimationFrame(()=>cards.get(job.id)?.scrollIntoView({behavior:'smooth',block:'start'}));
  } catch(error){toast(error.message,true);}finally{submitting=false;controls();}
});
promptInput.addEventListener('keydown',event=>{if((event.metaKey||event.ctrlKey)&&event.key==='Enter'){event.preventDefault();if(!$('#generate').disabled)form.requestSubmit();}});
chat.addEventListener('click',async event=>{
  const preview=event.target.closest('[data-preview]');
  if(preview){
    previews = [...preview.closest('.image-wall').querySelectorAll('[data-preview]')];
    showImage(previews.indexOf(preview));
    $('#lightbox').showModal();
    return;
  }
  const reuse=event.target.closest('[data-reuse]');
  if(reuse){if(running)return toast('请等待当前生成完成。');const job=jobs.get(reuse.dataset.reuse);$('#ratio').value=job.ratio;$('#scene').value=job.scene;$('#count').value=job.count;promptInput.value=job.prompt;promptInput.focus();if(!selected)toast('参数已恢复，请重新选择商品图。');return;}
  const cancel=event.target.closest('[data-cancel]');
  if(cancel){cancel.disabled=true;cancel.textContent='停止中';try{const response=await fetch(`/api/jobs/${cancel.dataset.cancel}/cancel`,{method:'POST'});if(!response.ok)throw new Error('停止请求失败，请重试。');}catch(error){toast(error.message,true);cancel.disabled=false;cancel.textContent='停止';}}
});
let previews = [], activeImage = 0;
function showImage(index) {
  if (!previews[index]) return;
  activeImage = index;
  const preview = previews[index];
  $('#lightbox img').src = preview.dataset.preview;
  $('#lightbox img').alt = preview.querySelector('img').alt;
  $('#lightbox a').href = preview.dataset.download;
  $('#position').textContent = (index + 1) + ' / ' + previews.length;
  $('#previous').disabled = index === 0;
  $('#following').disabled = index === previews.length - 1;
}
$('#previous').onclick = () => showImage(activeImage - 1);
$('#following').onclick = () => showImage(activeImage + 1);
$('#lightbox').addEventListener('keydown', event => {
  if (!['ArrowLeft','ArrowRight'].includes(event.key)) return;
  event.preventDefault();
  showImage(activeImage + (event.key === 'ArrowLeft' ? -1 : 1));
});
$('#lightbox').addEventListener('close', () => {
  previews = [];
  $('#lightbox img').removeAttribute('src');
});
$('#lightbox .lightbox-close').addEventListener('click',()=>$('#lightbox').close());
$('#lightbox').addEventListener('click',event=>{if(event.target===$('#lightbox'))$('#lightbox').close();});
function newChat() {
  if(running || compressing)return toast('当前任务结束后可以新建对话。');
  hideBefore(Date.now());
  $('#records').hidden = true;
  $('#query').value = $('#status').value = '';
  $('#remove-image').click();
  form.reset();
  cards.clear();
  chat.replaceChildren();
  welcome.hidden = false;
  window.scrollTo({top:0,behavior:'smooth'});
  promptInput.focus({preventScroll:true});
}
$('#new-chat').onclick = $('#header-new').onclick = newChat;

function filterHistory() {
  const term = $('#query').value.trim().toLowerCase();
  const status = $('#status').value;
  let count = 0;
  for (const [id, card] of cards) {
    const job = jobs.get(id);
    const text = [job.prompt, job.scene, job.ratio].join(' ').toLowerCase();
    card.hidden = Boolean(status && status !== job.status) || !text.includes(term);
    if (!card.hidden) count++;
  }
  $('#total').textContent = count ? count + ' / ' + cards.size + ' 条记录' : '没有匹配记录';
}
$('#query').oninput = $('#status').onchange = filterHistory;
function showHistory() {
  if (!jobs.size) return toast('还没有生成记录，上传商品图开始吧。');
  hideBefore(0);
  for (const job of jobs.values()) if (!cards.has(job.id)) render(job);
  const sorted = [...jobs.values()].sort((a,b) => b.createdAt - a.createdAt);
  chat.replaceChildren(...sorted.map(job => cards.get(job.id)));
  $('#records').hidden = false;
  filterHistory();
  window.scrollTo({top:0,behavior:'smooth'});
}
$('#history').addEventListener('click',showHistory);$('#header-history').addEventListener('click',showHistory);$('#workspace').addEventListener('click',()=>promptInput.focus());
function updateTimers(){document.querySelectorAll('[data-start]').forEach(el=>{const seconds=Math.floor((Date.now()-Number(el.dataset.start))/1000);el.textContent=`${Math.floor(seconds/60).toString().padStart(2,'0')}:${(seconds%60).toString().padStart(2,'0')}`;});}
setInterval(updateTimers,1000);
async function init() {
  $('#recheck').disabled = true;
  try {
    const configResponse = await fetch('/api/config');
    if (!configResponse.ok) throw new Error();
    const config = await configResponse.json();
    const response = await fetch('/api/jobs');
    if (!response.ok) throw new Error();
    const history = await response.json();
    configured = Boolean(config.configured);
    $('#connection').innerHTML = configured ? '<i></i> 工作台已就绪' : '<i></i> 服务端待配置';
    $('#connection').classList.toggle('offline', !configured);
    $('#setup').hidden = configured;
    $('#setup-text').textContent = '要生成图片，请在项目目录另开终端，运行 node scripts/configure.mjs 配置 Dify 密钥，然后重新检测。';
    for (const job of history) { render(job); connect(job); }
  } catch {
    configured = false;
    $('#connection').innerHTML = '<i></i> 连接异常';
    $('#connection').classList.add('offline');
    $('#setup').hidden = false;
    $('#setup-text').textContent = '无法读取工作台配置或任务记录。请确认本机服务已启动，再重新检测。';
  } finally {
    $('#recheck').disabled = false;
    controls();
  }
}
$('#recheck').onclick = init;
init();
