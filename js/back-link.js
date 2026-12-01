// Sahnelerin sol üstündeki geri düğmesi ("← Salona dön", "← Rafa dön"…) için ortak yazım.
// Düğmede iki yazı var: tam ad ve kısa ad ("← Geri"). Çok dar ekranlarda (CSS) yalnızca kısa ad
// görünür, sağ üstteki dil ve CV düğmeleriyle çakışmasın. Ekran okuyucu her zaman tam adı okur
// (aria-label; baştaki ok işareti okunmasın diye atılır).
import { t } from './i18n.js';

export function setBackLabel(link, text) {
  const full = document.createElement('span');
  full.className = 'back-full';
  full.textContent = text;
  const short = document.createElement('span');
  short.className = 'back-short';
  short.textContent = t('app.backShort');
  link.replaceChildren(full, short);
  link.setAttribute('aria-label', text.replace(/^←\s*/, ''));
}
