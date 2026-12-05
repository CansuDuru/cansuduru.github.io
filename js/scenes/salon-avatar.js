// Salondaki avatar: ara sıra ekranın sol kenarından eğilerek gelir, parmağıyla ismi gösterir,
// dirsek hizasındaki yırtık parşömen balonda "Bana soru sor" der; sonra geri çekilir.
// Avatar, balon ve isim üçü de sohbet sahnesine (#/sohbet) götürür.
//
// İki hâli var:
//   - Sohbet henüz açılmadı: "Bana soru sor". 3 sn sonra gelir, 25 sn arayla en fazla 3 kez.
//   - Sohbet bu oturumda açıldı: aynı tanıtımı tekrarlamaz; salona her dönüşte yalnızca bir kez,
//     biraz geç gelir ve "Başka bir sorun var mı?" der. Böylece darlamadan tanıdık bir yüz olarak kalır.
//
// Avatar süsleyici bir yardımcıdır: klavye ve ekran okuyucu kullanıcıları sohbete her zaman
// görünen isim bağlantısından ulaşır. Bu yüzden avatar Tab sırasına girmez (aria-hidden).
import { t } from '../i18n.js';

const CHAT_HASH = '#/sohbet';
const AVATAR_SRC = 'assets/img/avatar.webp';
const NOT_READY_RETRY = 1000; // avatar görseli henüz inmediyse bu kadar sonra yeniden dene
const CHAT_VISITED_KEY = 'chatVisited'; // sohbet bu oturumda açıldı mı

// Zamanlama (ms): salon açıldıktan sonra ilk geliş, ekranda kalma, iki geliş arası.
const FIRST_DELAY = 3000;
const VISIBLE_FOR = 7000;
const GAP = 25000;
const MAX_APPEARANCES = 3; // bir ziyarette en fazla
const RETURN_DELAY = 8000; // sohbet açıldıktan sonra: salona dönüşte tek geliş

// Görseldeki noktalar, kırpılmış avatar.webp'nin genişlik/yüksekliğine oranla (0–1).
const FIGURE_RATIO = 700 / 1015;
const FINGERTIP = { x: 0.86, y: 0.796 };
const ELBOW = { x: 0.36, y: 0.63 };
const TILT_DEG = 25; // avatar bu açıyla sağa eğilir, baş ve kol ekrana uzanır

let appearances = 0;
let returning = false; // sohbet açıldıktan sonraki hâl: salona dönüşte tek, seyrek geliş
let active = false; // döngü çalışıyor mu (salon açık ve menü kapalı)
let timer = null;
let hovering = false;

export function createAvatar() {
  const avatar = document.createElement('a');
  avatar.className = 'salon-avatar';
  avatar.href = CHAT_HASH;
  avatar.tabIndex = -1;
  avatar.setAttribute('aria-hidden', 'true');

  // Görselin adresi henüz verilmez (bkz. loadAvatarImage): avatar 3 sn sonra geldiği için
  // görseli, salonun kendi görseliyle aynı anda inip ilk ekranı yavaşlatmasın.
  const figure = document.createElement('img');
  figure.className = 'salon-avatar-figure';
  figure.alt = '';
  figure.decoding = 'async';

  // Balon: gölge dış kutuda (filter), yırtık kenar iç kutuda (clip-path). Gölge, kırpılan
  // kutunun kendisine verilse kenarlarla birlikte kesilirdi.
  const bubble = document.createElement('span');
  bubble.className = 'salon-bubble';
  const paper = document.createElement('span');
  paper.className = 'salon-bubble-paper';
  // Metinler her gelişte hâle göre yazılır (bkz. appear).
  paper.append(document.createElement('strong'), document.createElement('em'));
  bubble.append(paper);

  avatar.append(figure, bubble);

  // Fare üstündeyken geri çekilmesin: ziyaretçi tıklamaya hazırlanırken kaçmasın.
  avatar.addEventListener('pointerenter', () => { hovering = true; });
  avatar.addEventListener('pointerleave', () => { hovering = false; });
  return avatar;
}

// Salon görseli indikten sonra çağrılır: avatar görseli istenir. İnince "is-loaded" eklenir;
// balonun parşömen dokusu (CSS) da ancak o zaman yüklenir ve avatar ancak o zaman gelebilir.
export function loadAvatarImage(avatar) {
  const figure = avatar.querySelector('.salon-avatar-figure');
  if (figure.getAttribute('src')) return;
  figure.addEventListener('load', () => avatar.classList.add('is-loaded'), { once: true });
  figure.src = AVATAR_SRC;
}

// Salon her gösterildiğinde (ilk açılış, menüden ya da başka sahneden dönüş) çağrılır.
export function startAvatarCycle(scene) {
  stopAvatarCycle(scene);
  returning = chatVisited();
  if (!returning && appearances >= MAX_APPEARANCES) return;
  active = true;
  schedule(scene, returning ? RETURN_DELAY : FIRST_DELAY);
}

// Menü açılınca ya da salondan ayrılınca: zamanlayıcı durur, avatar anında gizlenir.
export function stopAvatarCycle(scene) {
  active = false;
  clearTimeout(timer);
  const avatar = scene.querySelector('.salon-avatar');
  if (avatar) {
    avatar.classList.add('is-instant');
    avatar.classList.remove('is-visible');
    void avatar.offsetWidth; // geçişsiz gizlensin, sonra geçişler yeniden açılsın
    avatar.classList.remove('is-instant');
  }
}

export function markChatVisited() {
  try {
    sessionStorage.setItem(CHAT_VISITED_KEY, '1');
  } catch {
    // depolama kullanılamıyor; avatar gelmeye devam eder, sorun değil
  }
}

function chatVisited() {
  try {
    return sessionStorage.getItem(CHAT_VISITED_KEY) === '1';
  } catch {
    return false;
  }
}

function schedule(scene, delay) {
  clearTimeout(timer);
  timer = setTimeout(() => appear(scene), delay);
}

function appear(scene) {
  if (!active) return;
  // Salon artık görünmüyorsa (başka sahneye geçildi) döngüyü bırak; dönüşte yeniden başlar.
  if (!scene.classList.contains('is-active') || scene.inert) {
    active = false;
    return;
  }
  // Sekme arka plandaysa bekle; ziyaretçi dönünce kısa bir süre sonra gelsin.
  if (document.hidden) {
    document.addEventListener('visibilitychange', () => {
      if (active) schedule(scene, returning ? RETURN_DELAY : FIRST_DELAY);
    }, { once: true });
    return;
  }

  const avatar = scene.querySelector('.salon-avatar');
  // Yavaş bağlantı: görsel henüz inmedi. Yarım avatar göstermek yerine biraz sonra yeniden dene.
  if (!avatar.classList.contains('is-loaded')) {
    schedule(scene, NOT_READY_RETRY);
    return;
  }
  avatar.querySelector('.salon-bubble-paper strong').textContent =
    t(returning ? 'salon.avatar.returnBubble' : 'salon.avatar.bubble');
  avatar.querySelector('.salon-bubble-paper em').textContent =
    t(returning ? 'salon.avatar.returnHint' : 'salon.avatar.hint');
  layoutAvatar(scene, avatar); // balonun genişliği metne göre değiştiği için metinden sonra
  avatar.classList.add('is-visible');
  appearances += 1;
  timer = setTimeout(() => leave(scene, avatar), VISIBLE_FOR);
}

function leave(scene, avatar) {
  if (!active) return;
  if (hovering) {
    timer = setTimeout(() => leave(scene, avatar), 1500);
    return;
  }
  avatar.classList.remove('is-visible');
  // Sohbet açıldıktan sonra bu dönüşteki tek geliş buydu; bir sonraki salona dönüşte yine gelir.
  if (!returning && appearances < MAX_APPEARANCES) schedule(scene, GAP);
}

// Avatarı, parmak ucu ismin üstüne gelecek şekilde yerleştirir. İsmin yeri ekrana göre değiştiği
// (sol alt köşe, yazı boyutu clamp ile) ve avatar eğik durduğu için konum JS'te hesaplanır.
// Değerler CSS değişkeni olarak verilir; görünüm ve geçişler CSS'te.
export function layoutAvatar(scene, avatar) {
  if (!avatar) return;
  const portrait = window.matchMedia('(orientation: portrait)').matches;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  // Boy: masaüstünde ekran yüksekliğinin ~%58'i, mobilde ~%31'i (rafları kapatmasın).
  const height = portrait ? Math.min(vh * 0.31, vw * 0.68) : Math.min(vh * 0.58, vw * 0.33);
  const width = height * FIGURE_RATIO;

  // Görseldeki bir noktanın, sol üst köşe etrafında döndürüldükten sonraki yeri.
  const angle = (TILT_DEG * Math.PI) / 180;
  const rotate = (point) => {
    const x = point.x * width;
    const y = point.y * height;
    return {
      x: x * Math.cos(angle) - y * Math.sin(angle),
      y: x * Math.sin(angle) + y * Math.cos(angle),
    };
  };

  // Hedef: ismin ilk üçte birinin hemen üstü.
  const sceneBox = scene.getBoundingClientRect();
  const nameBox = scene.querySelector('.salon-name-link').getBoundingClientRect();
  const target = {
    x: nameBox.left - sceneBox.left + nameBox.width * 0.3,
    y: nameBox.top - sceneBox.top + 2,
  };
  const tip = rotate(FINGERTIP);
  const left = target.x - tip.x;
  const top = target.y - tip.y;

  // Balon dirsek hizasında, avatarın hemen sağında.
  const elbow = rotate(ELBOW);
  const bubbleX = elbow.x + height * (portrait ? 0.136 : 0.11);
  const bubbleY = elbow.y - height * (portrait ? 0.15 : 0.1);

  avatar.style.left = `${left}px`;
  avatar.style.top = `${top}px`;
  avatar.style.setProperty('--figure-h', `${height}px`);
  avatar.style.setProperty('--tilt', `${TILT_DEG}deg`);
  avatar.style.setProperty('--bubble-x', `${bubbleX}px`);
  avatar.style.setProperty('--bubble-y', `${bubbleY}px`);
  // Gizliyken avatarı (balonuyla birlikte) ekranın tamamen dışına itecek mesafe.
  const bubbleWidth = avatar.querySelector('.salon-bubble').offsetWidth;
  const slide = left + Math.max(tip.x, bubbleX + bubbleWidth) + 40;
  avatar.style.setProperty('--slide', `${slide}px`);
}
