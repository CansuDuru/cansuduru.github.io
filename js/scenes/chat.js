// Sohbet sahnesi (#/sohbet): arka planda avatarın bulunduğu kütüphane görseli, üstünde sohbet paneli.
// Masaüstünde panel sağdaki rafların önünde, mobilde ekranın alt yarısında durur; avatarın yüzü
// her iki durumda da görünür kalır.
//
// Panel: başlık, mesaj geçmişi, hazır soru düğmeleri ve yazı kutusu. Ziyaretçi bir soru seçer ya da
// yazar; kısa bir "yazıyor…" beklemesinden sonra avatar cevap verir.
// Cevaplar data/chat.<dil>.json'da konu konu durur (topics): her konunun anahtar kelimeleri, cevabı
// ve ilgili parşömene giden bağlantıları var. "question" alanı olan konular hazır soru düğmesi olur.
// Eşleşen konu yoksa yedek cevap (fallback) e-posta ile doğrudan yazmayı önerir.
// Sohbet, sahneden çıkıp geri dönünce kaldığı yerden sürer (sayfa yenilenene kadar).
import { loadChat, t } from '../i18n.js';
import { createLink, safeLinks } from '../links.js';
import { setBackLabel } from '../back-link.js';
import { markChatVisited } from './salon-avatar.js';

const TYPING_DELAY = 700; // ms: cevaptan önce "yazıyor…" göstergesi
const MAX_QUESTION_LENGTH = 300;

let busy = false; // avatar cevap hazırlarken yeni soru alınmaz
let chatData = null; // { topics, fallback }; yüklenemezse boş veri, yalnızca yedek cevap
let chatDataReady = null; // veri yüklenmeden sorulan soru, yüklenmesini bekler

export function renderChat(element, { wasActive }) {
  markChatVisited(); // salondaki avatar artık tanıtım yerine "Başka bir sorun var mı?" der, daha seyrek gelir
  if (!element.dataset.ready) {
    element.dataset.ready = 'true';
    buildChat(element);
  }

  // Başka bir sahneden gelindi: odak sahne başlığına (ekran okuyucu "Bana soru sor" okur).
  // focusVisible: false → fareyle gelende odak çerçevesi çizilmesin.
  if (!wasActive) {
    element.querySelector('.chat-heading').focus({ preventScroll: true, focusVisible: false });
  }
}

function buildChat(element) {
  // Sabit iskelet: veri içermez; metinler aşağıda textContent / setAttribute ile yazılır.
  element.innerHTML = `
    <div class="scene-frame">
      <picture>
        <!-- Dikey ekranda mobil görsel, aksi hâlde masaüstü görseli seçilir. -->
        <source media="(orientation: portrait)" srcset="assets/img/mobile/sohbet.webp">
        <img class="scene-image" src="assets/img/desktop/sohbet.webp" alt="">
      </picture>
    </div>
    <a class="chat-back" href="#/salon"></a>
    <section class="chat-panel">
      <h1 class="chat-heading" tabindex="-1"></h1>
      <div class="chat-log" role="log" aria-live="polite"></div>
      <div class="chat-suggestions" role="group"></div>
      <form class="chat-form" novalidate>
        <label class="visually-hidden" for="chat-input"></label>
        <input class="chat-input" id="chat-input" type="text" autocomplete="off" enterkeyhint="send">
        <button class="chat-send" type="submit"></button>
      </form>
    </section>
  `;
  const find = (selector) => element.querySelector(selector);
  find('.scene-image').alt = t('chat.alt');
  setBackLabel(find('.chat-back'), t('chat.back'));
  find('.chat-heading').textContent = t('chat.heading');
  find('.chat-heading').id = 'chat-heading';
  find('.chat-panel').setAttribute('aria-labelledby', 'chat-heading');
  find('.chat-log').setAttribute('aria-label', t('chat.logLabel'));
  find('.chat-suggestions').setAttribute('aria-label', t('chat.suggestionsLabel'));
  find('.chat-form label').textContent = t('chat.inputLabel');
  find('.chat-input').placeholder = t('chat.placeholder');
  find('.chat-input').maxLength = MAX_QUESTION_LENGTH;
  find('.chat-send').textContent = t('chat.send');

  addMessage(element, 'avatar', t('chat.greeting'));

  find('.chat-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const input = find('.chat-input');
    if (ask(element, input.value)) input.value = '';
  });

  // Veri dosyası yüklenemezse sohbet yine çalışır: hazır soru çıkmaz, her soruya yedek cevap gelir.
  chatDataReady = loadChat()
    .then((data) => prepareData(data))
    .catch((error) => {
      console.error(error);
      return prepareData({});
    })
    .then((data) => {
      chatData = data;
      renderSuggestions(element, data.topics.filter((topic) => topic.question));
    });
}

// Anahtar kelimeleri bir kez sadeleştirir (eşleştirmede her soruda tekrar yapılmasın).
function prepareData(data) {
  const topics = (Array.isArray(data.topics) ? data.topics : [])
    .filter((topic) => typeof topic.answer === 'string' && Array.isArray(topic.keywords))
    .map((topic) => ({
      ...topic,
      matchers: topic.keywords.map(normalize).filter(Boolean),
    }));
  const fallback = typeof data.fallback?.answer === 'string'
    ? data.fallback
    : { answer: t('chat.fallback'), links: [] };
  return { topics, fallback };
}

function renderSuggestions(element, topics) {
  const group = element.querySelector('.chat-suggestions');
  for (const topic of topics) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'chat-suggestion';
    button.dataset.topic = topic.id;
    button.textContent = topic.question;
    button.addEventListener('click', () => {
      if (!ask(element, topic.question, topic)) return;
      // Düğme kaybolunca odak yazı kutusuna geçer (klavyede odak kaybolmasın).
      element.querySelector('.chat-input').focus({ preventScroll: true });
    });
    group.append(button);
  }
}

// Soruyu sohbete ekler ve cevabı hazırlar. Soru kabul edildiyse true döner.
// Hazır soru düğmesinden gelindiyse konusu bellidir (topic); yazılan soruda eşleştirme yapılır.
function ask(element, rawQuestion, topic = null) {
  const question = rawQuestion.trim().slice(0, MAX_QUESTION_LENGTH);
  if (!question || busy) return false;
  busy = true;
  addMessage(element, 'visitor', question);

  const log = element.querySelector('.chat-log');
  log.setAttribute('aria-busy', 'true');
  const typing = createTypingIndicator();
  log.append(typing);
  scrollToEnd(log);

  // Veri henüz yüklenmediyse onu da bekle (çoğunlukla çoktan yüklenmiş olur).
  // Birden çok soru sorulduysa cevaplar sırayla, aralarında yine kısa bir "yazıyor…" ile gelir.
  chatDataReady.then(async () => {
    const replies = topic ? [topic] : findTopics(question);
    if (!replies.length) replies.push(chatData.fallback);
    for (const [index, reply] of replies.entries()) {
      if (index > 0) {
        log.setAttribute('aria-busy', 'true');
        log.append(typing);
        scrollToEnd(log);
      }
      await wait(TYPING_DELAY);
      typing.remove();
      log.removeAttribute('aria-busy'); // her cevap geldiği anda okunsun
      addMessage(element, 'avatar', reply.answer, reply.links);
      // Cevaplanan konunun hazır sorusu listeden kalkar (yazarak sorulduysa da).
      if (reply.id) element.querySelector(`.chat-suggestion[data-topic="${CSS.escape(reply.id)}"]`)?.remove();
    }
    busy = false;
  });
  return true;
}

function wait(ms) {
  return new Promise((resolve) => { setTimeout(resolve, ms); });
}

// Bir mesajda birden çok soru olabilir ("Projelerin neler, bir de hangi dilleri biliyorsun?").
// Mesaj noktalama işaretlerinden ve bağlaçlardan parçalara bölünür; her parçaya en uygun konu
// bulunur, aynı konu bir kez cevaplanır, sıra sorudaki sırayla aynıdır (en fazla MAX_REPLIES).
// Selamlama / teşekkür gibi "social" konular, yanında asıl bir soru varsa atlanır
// ("Selam, projelerin neler?" → yalnızca projeler).
const MAX_REPLIES = 4;
const SPLIT_PATTERN = /[?!.;,\n]+|\s+(?:ve|ayrıca|ayrica|bir de|peki|and|also|plus)\s+/i;

function findTopics(question) {
  const found = [];
  for (const part of question.split(SPLIT_PATTERN)) {
    const topic = findTopic(part);
    if (topic && !found.includes(topic)) found.push(topic);
  }
  // Bölünmüş parçalar hiçbir konuya uymadıysa soru bütün olarak denenir.
  if (!found.length) {
    const topic = findTopic(question);
    if (topic) found.push(topic);
  }
  const main = found.filter((topic) => !topic.social);
  return (main.length ? main : found.slice(0, 1)).slice(0, MAX_REPLIES);
}

// Soruyu konulara göre puanlar: her eşleşen anahtar kelime, içindeki kelime sayısı kadar puan
// (çok kelimeli ifadeler daha belirleyici). En yüksek puanlı konu döner; eşitlikte dosyadaki sıra.
function findTopic(question) {
  const text = normalize(question);
  if (!text) return null;
  const words = text.split(' ');
  let best = null;
  let bestScore = 0;
  for (const topic of chatData.topics) {
    let score = 0;
    for (const keyword of topic.matchers) {
      if (matches(keyword, text, words)) score += keyword.split(' ').length;
    }
    if (score > bestScore) {
      best = topic;
      bestScore = score;
    }
  }
  return best;
}

// Tek kelimelik anahtar, sorudaki bir kelimenin başıyla eşleşir: "proje" → "projelerin" (Türkçe ekler).
// Çok kısa anahtarlar (go, cv, hi…) yalnızca tam kelime olarak sayılır; "going" ya da "hiç" eşleşmesin.
// Çok kelimeli anahtar, soruda kelime sınırında başlayan bir ifade olarak aranır.
function matches(keyword, text, words) {
  if (keyword.includes(' ')) return ` ${text}`.includes(` ${keyword}`);
  if (keyword.length <= 3) return words.includes(keyword);
  return words.some((word) => word.startsWith(keyword));
}

// "Çalıştın mı?" → "calistin mi": küçük harf, Türkçe ve aksanlı harfler düz harfe, noktalama boşluğa.
// Böylece ziyaretçi Türkçe karakter kullanmasa da (ör. "calistin") aynı cevap bulunur.
function normalize(value) {
  return String(value)
    .toLocaleLowerCase('tr')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9&]+/g, ' ')
    .trim();
}

function addMessage(element, author, text, links = []) {
  const log = element.querySelector('.chat-log');
  const message = document.createElement('p');
  message.className = `chat-message chat-message--${author}`;
  // Ekran okuyucu kimin konuştuğunu duysun ("Cansu: …" / "Sen: …"); görsel olarak baloncuk yönü yeter.
  const speaker = document.createElement('span');
  speaker.className = 'visually-hidden';
  speaker.textContent = `${t(author === 'avatar' ? 'chat.avatarName' : 'chat.visitorName')}: `;
  message.append(speaker, document.createTextNode(text));
  // Cevaptaki bağlantılar (ilgili parşömen, e-posta…) metnin altında; izin listesinden geçenler.
  const allowed = safeLinks(links);
  if (allowed.length) {
    const list = document.createElement('span');
    list.className = 'chat-links';
    list.append(...allowed.map(createLink));
    message.append(list);
  }
  log.append(message);
  // Avatarın cevabı uzun olabilir: cevabın başı görünsün (dar ekranda sonu aşağıda kalır, kaydırılır).
  // Ziyaretçinin sorusunda ise en alta kayılır.
  if (author === 'avatar') revealStart(log, message);
  else scrollToEnd(log);
}

function revealStart(log, message) {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const top = message.offsetTop - log.offsetTop - 8;
  log.scrollTo({ top: Math.max(top, 0), behavior: reduce ? 'auto' : 'smooth' });
}

// Üç nokta: avatar yazıyor. Yalnızca görsel; ekran okuyucu cevabın kendisini okur.
function createTypingIndicator() {
  const typing = document.createElement('p');
  typing.className = 'chat-message chat-message--avatar chat-typing';
  typing.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 3; i += 1) typing.append(document.createElement('span'));
  return typing;
}

function scrollToEnd(log) {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  log.scrollTo({ top: log.scrollHeight, behavior: reduce ? 'auto' : 'smooth' });
}
