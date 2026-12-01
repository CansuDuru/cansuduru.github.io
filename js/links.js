// İçerikten gelen bağlantılar (parşömen, sohbet cevapları) burada güvenle <a>'ya dönüştürülür.
// Güvenlik: adres yalnızca bilinen, zararsız türlerden olabilir. Böylece içeriğe yanlışlıkla
// "javascript:" gibi çalıştırılabilir bir adres girse de yok sayılır.
//   https://…  dış site · mailto:…  e-posta · #/…  site içi sahne · assets/…  sitenin kendi dosyası
export function isSafeUrl(url) {
  return typeof url === 'string' && /^(https:\/\/|mailto:|#\/|assets\/)/i.test(url);
}

// Güvenli bağlantıları ayıklar; atlananları konsolda bildirir. Veri dosyasında "links" yanlış
// biçimde yazılmışsa (liste değilse) bağlantısız devam edilir, sayfa hata vermez.
export function safeLinks(links = []) {
  if (!Array.isArray(links)) return [];
  return links.filter((link) => {
    if (isSafeUrl(link?.url)) return true;
    console.warn(`Güvenli olmayan bağlantı atlandı: ${link?.url}`);
    return false;
  });
}

// Bağlantı türüne göre davranış ve sınıf (yanındaki işaret CSS'te) belirlenir.
export function createLink(link) {
  const a = document.createElement('a');
  a.href = link.url;
  a.textContent = link.label;
  if (link.url.startsWith('#')) {
    // Site içi adres (ör. #/cv): aynı sekmede, sahne değişimiyle açılır.
    a.className = 'link-internal';
  } else if (link.url.startsWith('mailto:')) {
    // E-posta: e-posta uygulamasını açar; yeni sekme açmaya gerek yok (boş sekme kalırdı).
    a.className = 'link-mail';
  } else if (link.url.toLowerCase().endsWith('.pdf') && !link.open) {
    // PDF: tarayıcıda açmak yerine indirilir. ("open": true olan PDF bağlantısı ise
    // aşağıdaki gibi yeni sekmede, tarayıcının PDF görüntüleyicisinde açılır.)
    a.className = 'link-download';
    a.download = '';
  } else {
    // Dış web adresi: yeni sekmede açılsın, site kapanmasın.
    a.className = 'link-external';
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
  }
  return a;
}
