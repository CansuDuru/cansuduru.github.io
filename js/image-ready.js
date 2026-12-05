// Bir görselin inip inmediğini bildirir. İlk ekranın asıl görseli (LCP) inmeden sonraki
// sahnelerin görselleri ya da avatar istenmesin diye kullanılır: yavaş bağlantıda hepsi aynı
// anda inerse bant genişliğini paylaşır ve ilk ekran gecikir.
// Görsel yoksa ya da yüklenemezse de sonuç döner (bekleyen iş takılı kalmasın).
export function whenImageReady(image) {
  if (!image || image.complete) return Promise.resolve();
  return new Promise((resolve) => {
    image.addEventListener('load', resolve, { once: true });
    image.addEventListener('error', resolve, { once: true });
  });
}
