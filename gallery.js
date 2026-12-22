'use strict';
const byId = id => document.getElementById(id);
const split = byId('split');
const modes = [byId('after'), byId('both'), byId('before')];
const choices = [...document.querySelectorAll('.choices button')];

function compare(value) {
  split.value = value;
  byId('frame').style.setProperty('--split', value + '%');
  document.querySelector('.line').hidden = value === 0 || value === 100;
  document.querySelector('.left').hidden = value < 25;
  byId('label').hidden = value > 67;
  split.setAttribute('aria-valuetext', '原图 ' + value + '%，成片 ' + (100 - value) + '%');
  const mode = value === 0 ? 0 : value === 100 ? 2 : 1;
  modes.forEach((button,i) => button.setAttribute('aria-pressed', String(i === mode)));
}
split.oninput = () => compare(split.valueAsNumber);
modes.forEach((button,i) => button.onclick = () => compare(50 * i));
compare(0);
for (const choice of choices) {
  choice.onclick = () => {
    for (const item of choices) item.setAttribute('aria-pressed',String(item === choice));
    const src = choice.querySelector('img').getAttribute('src');
    byId('result').src = src;
    byId('result').alt = choice.dataset.label + '成片';
    byId('label').textContent = choice.dataset.label;
    byId('download').href = src;
    if (split.valueAsNumber === 100) compare(0);
  };
}
byId('copy').onclick = async () => {
  const commands = byId('commands');
  try {
    await navigator.clipboard.writeText(commands.textContent);
    byId('feedback').textContent = '已复制';
  } catch {
    getSelection().selectAllChildren(commands);
    byId('feedback').textContent = '已选中，请手动复制';
  }
};
