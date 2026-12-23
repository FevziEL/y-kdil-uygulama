#!/usr/bin/env node
/* Kişisel sınav dosyasını şifreleyip js/data/vault.js üretir (AES-256-GCM, anahtar PBKDF2 ile koddan).
 * Kod depoya yazılmaz; dosyayı yalnızca kodu bilen açabilir.
 *   VAULT_CODE=XXXX-XXXX-XXXX-XXXX-XXXX node tools/make-vault.js /yol/sinav-dosyasi.json
 * Yeni kod üretmek için: node tools/make-vault.js --new-code */
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";   // karışan karakterler (0/O, 1/I) yok

if (process.argv[2] === "--new-code") {
  const c = Array.from({ length: 20 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join("");
  console.log(c.match(/.{4}/g).join("-"));
  process.exit(0);
}
const code = String(process.env.VAULT_CODE || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const src = process.argv[2];
if (code.length < 20 || !src) { console.error("Kullanım: VAULT_CODE=<20 karakter> node tools/make-vault.js dosya.json"); process.exit(1); }
const plain = fs.readFileSync(src);
const d = JSON.parse(plain);
if (d.type !== "yokdil-exam-pack") throw new Error("Sınav dosyası değil");

const iter = 210000, salt = crypto.randomBytes(16), iv = crypto.randomBytes(12);
const key = crypto.pbkdf2Sync(code, salt, iter, 32, "sha256");
const c = crypto.createCipheriv("aes-256-gcm", key, iv);
const data = Buffer.concat([c.update(plain), c.final(), c.getAuthTag()]);   // WebCrypto düzeni: veri + etiket
const vault = { v: 1, iter, salt: salt.toString("base64"), iv: iv.toString("base64"), data: data.toString("base64") };
fs.writeFileSync(path.join(__dirname, "../js/data/vault.js"),
  "/* OTOMATİK ÜRETİLİR (tools/make-vault.js). Şifreli kişisel içerik; kod olmadan okunamaz. */\nwindow.VAULT = " + JSON.stringify(vault) + ";\n");
console.log("vault.js yazıldı: " + Math.round(data.length / 1024) + " KB şifreli veri");
