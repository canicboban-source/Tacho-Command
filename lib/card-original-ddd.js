// The card file exactly as the tachograph sent it. It lives only in page memory:
// never store it, put it into telemetry or rebuild it from the parsed card.
export const cardOriginalDddCopy = Object.freeze({
  sr: {save:'Sačuvaj DDD', ready:'Originalni DDD sa kartice, bez izmena. Sačuvaj ga odmah: nestaje kad zatvoriš ili osvežiš aplikaciju. Fajl sadrži lične podatke.', missing:'Originalni DDD sa kartice može da se sačuva samo odmah posle uspešnog očitavanja. Sačuvani prikaz ga ne sadrži.'},
  en: {save:'Save DDD', ready:'Original DDD from the card, unchanged. Save it now: it is gone once you close or refresh the app. The file contains personal data.', missing:'The original DDD from the card can only be saved right after a successful read. The saved overview does not contain it.'},
  de: {save:'DDD speichern', ready:'Original-DDD von der Karte, unverändert. Jetzt speichern: Beim Schließen oder Neuladen der App geht sie verloren. Die Datei enthält personenbezogene Daten.', missing:'Die Original-DDD von der Karte kann nur direkt nach einer erfolgreichen Auslesung gespeichert werden. Die gespeicherte Übersicht enthält sie nicht.'},
  ru: {save:'Сохранить DDD', ready:'Оригинальный DDD с карты, без изменений. Сохраните сразу: он исчезнет при закрытии или обновлении приложения. Файл содержит персональные данные.', missing:'Оригинальный DDD с карты можно сохранить только сразу после успешного считывания. В сохранённом обзоре его нет.'},
  bg: {save:'Запази DDD', ready:'Оригинален DDD от картата, без промени. Запази го веднага: изчезва при затваряне или опресняване на приложението. Файлът съдържа лични данни.', missing:'Оригиналният DDD от картата може да се запази само веднага след успешно прочитане. Запазеният преглед не го съдържа.'},
  ro: {save:'Salvează DDD', ready:'DDD original de pe card, nemodificat. Salvează-l acum: dispare când închizi sau reîncarci aplicația. Fișierul conține date personale.', missing:'Fișierul DDD original de pe card poate fi salvat doar imediat după o citire reușită. Rezumatul salvat nu îl conține.'},
  hu: {save:'DDD mentése', ready:'Eredeti DDD a kártyáról, változtatás nélkül. Mentse el most: az alkalmazás bezárásakor vagy frissítésekor elvész. A fájl személyes adatokat tartalmaz.', missing:'A kártya eredeti DDD-fájlja csak közvetlenül a sikeres kiolvasás után menthető. A mentett áttekintés nem tartalmazza.'},
});

const pad = (value) => String(value).padStart(2, "0");

// Date and time only: a file name is visible to other apps, so no name or card number.
export function originalDddFileName(readAtIso) {
  const parsed = new Date(readAtIso ?? Number.NaN);
  const at = Number.isFinite(parsed.getTime()) ? parsed : new Date();
  return "TachoCommand-driver-card-" + at.getFullYear() + pad(at.getMonth() + 1) + pad(at.getDate())
    + "-" + pad(at.getHours()) + pad(at.getMinutes()) + pad(at.getSeconds()) + ".ddd";
}

export function saveOriginalDdd(payload, readAtIso) {
  if (!(payload instanceof Uint8Array) || payload.byteLength === 0) return false;
  const url = URL.createObjectURL(new Blob([payload], { type: "application/octet-stream" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = originalDddFileName(readAtIso);
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return true;
}
