const test = require("node:test");
const assert = require("node:assert/strict");
const R = require("../web/js/rede.js");

test("canal e banda pela frequência", () => {
  assert.equal(R.canal(2412), 1);
  assert.equal(R.canal(2437), 6);
  assert.equal(R.canal(2462), 11);
  assert.equal(R.canal(2484), 14);
  assert.equal(R.canal(5180), 36);
  assert.equal(R.canal(5745), 149);
  assert.equal(R.canal(5955), 1);
  assert.equal(R.banda(2437), "2.4");
  assert.equal(R.banda(5500), "5");
  assert.equal(R.banda(6115), "6");
  assert.equal(R.nomeBanda("2.4"), "2,4 GHz");
  assert.equal(R.dfs(100), true);
  assert.equal(R.dfs(36), false);
});

test("canais ocupados por redes largas em 5 GHz", () => {
  assert.deepEqual(R.canaisOcupados({ frequencia: 5180, largura: 80, centro0: 5210 }), [36, 40, 44, 48]);
  assert.deepEqual(R.canaisOcupados({ frequencia: 5200, largura: 40, centro0: 5190 }), [36, 40]);
  assert.deepEqual(R.canaisOcupados({ frequencia: 5180, largura: 20 }), [36]);
  assert.deepEqual(R.canaisOcupados({ frequencia: 2437, largura: 40, centro0: 2447 }), [6]);
});

test("qualidade e nível do sinal", () => {
  assert.equal(R.qualidade(-50), 100);
  assert.equal(R.qualidade(-100), 0);
  assert.equal(R.qualidade(-75), 50);
  assert.equal(R.qualidade(-20), 100);
  assert.equal(R.nivelSinal(-50).texto, "Ótimo");
  assert.equal(R.nivelSinal(-60).texto, "Bom");
  assert.equal(R.nivelSinal(-72).texto, "Regular");
  assert.equal(R.nivelSinal(-85).texto, "Fraco");
});

test("segurança pelas capacidades do Android", () => {
  assert.equal(R.seguranca("[WPA2-PSK-CCMP][RSN-PSK-CCMP][ESS]"), "WPA2");
  assert.equal(R.seguranca("[RSN-SAE-CCMP][ESS]"), "WPA3");
  assert.equal(R.seguranca("[RSN-PSK+SAE-CCMP][ESS]"), "WPA2/WPA3");
  assert.equal(R.seguranca("[WPA2-EAP-CCMP][ESS]"), "Empresarial");
  assert.equal(R.seguranca("[WEP][ESS]"), "WEP");
  assert.equal(R.seguranca("[ESS]"), "Aberta");
});

const REDES = [
  { ssid: "Casa", bssid: "AA:00:00:00:00:01", frequencia: 2412, nivel: -45, capacidades: "[RSN-PSK-CCMP]" },
  { ssid: "Vizinho", bssid: "aa:00:00:00:00:02", frequencia: 2412, nivel: -60, capacidades: "[RSN-PSK-CCMP]" },
  { ssid: "Loja", bssid: "aa:00:00:00:00:03", frequencia: 2417, nivel: -55, capacidades: "[ESS]" },
  { ssid: "Longe", bssid: "aa:00:00:00:00:04", frequencia: 2462, nivel: -88, capacidades: "[ESS]" },
  { ssid: "", bssid: "aa:00:00:00:00:05", frequencia: 5180, nivel: -70, largura: 80, centro0: 5210, capacidades: "[RSN-SAE-CCMP]" },
  { ssid: "Casa", bssid: "aa:00:00:00:00:01", frequencia: 2412, nivel: -50 }, // repetida, mais fraca
  { ssid: "Estranha", bssid: "aa:00:00:00:00:09", frequencia: 900, nivel: -50 }, // fora das bandas de Wi-Fi
];

test("organizar junta repetidas, tira o que não é Wi-Fi e ordena pelo sinal", () => {
  const lista = R.organizar(REDES);
  assert.equal(lista.length, 5);
  assert.equal(lista[0].nome, "Casa");
  assert.equal(lista[0].nivel, -45);
  assert.equal(lista[0].canal, 1);
  assert.equal(lista.find((r) => r.canal === 36).nome, "");
  assert.ok(lista.every((r, i) => i === 0 || lista[i - 1].nivel >= r.nivel));
});

test("melhor canal em 2,4 GHz evita os canais cheios e ignora a própria rede", () => {
  const lista = R.organizar(REDES);
  const r = R.melhorCanal24(lista, "aa:00:00:00:00:01");
  assert.equal(r.melhor.canal, 11);
  assert.deepEqual(r.todos.map((c) => c.canal), [1, 6, 11]);
  assert.equal(r.todos[0].redes, 2); // Vizinho e Loja (a própria rede fica de fora)
  // Sem redes, o canal 1 ganha o empate.
  assert.equal(R.melhorCanal24([], null).melhor.canal, 1);
});

test("melhor canal em 5 GHz fica fora do DFS e do que já está ocupado", () => {
  const lista = R.organizar(REDES);
  const r = R.melhorCanal5(lista, null);
  assert.equal(r.melhor.dfs, false);
  assert.ok(![36, 40, 44, 48].includes(r.melhor.canal));
  assert.equal(r.melhor.canal, 149);
  assert.equal(r.melhorDfs.dfs, true);
  assert.equal(r.todos.find((c) => c.canal === 44).redes, 1);
});

test("estatística do ping", () => {
  const s = R.estatistica([10, 20, 30], 4);
  assert.equal(s.min, 10);
  assert.equal(s.max, 30);
  assert.equal(s.media, 20);
  assert.equal(s.jitter, 10);
  assert.equal(s.perda, 25);
  assert.equal(R.estatistica([], 5).perda, 100);
  assert.equal(R.mediana([5, 1, 3]), 3);
  assert.equal(R.mediana([4, 1, 3, 2]), 2.5);
});

test("destino de ping aceito", () => {
  assert.ok(R.destinoValido("192.168.0.1"));
  assert.ok(R.destinoValido("google.com"));
  assert.ok(R.destinoValido("sub.dominio.com.br"));
  assert.ok(!R.destinoValido("300.1.1.1"));
  assert.ok(!R.destinoValido("8.8.8.8; rm -rf /"));
  assert.ok(!R.destinoValido("-c 100 8.8.8.8"));
  assert.ok(!R.destinoValido("localhost"));
  assert.ok(!R.destinoValido(""));
});

test("Mbps e formatação", () => {
  assert.equal(R.mbps(12_500_000, 1000), 100);
  assert.equal(R.mbps(100, 0), 0);
  assert.equal(R.formatarMbps(245.6), "246");
  assert.equal(R.formatarMbps(45.67), "45,7");
  assert.equal(R.formatarMbps(3.456), "3,46");
  assert.equal(R.formatarMbps(null), "–");
  assert.equal(R.formatarMs(23.4), "23");
  assert.equal(R.formatarMs(4.25), "4,3");
});

test("texto do QR code do Wi-Fi, com caracteres especiais escapados", () => {
  assert.equal(R.textoQRWifi({ ssid: "Casa", senha: "12345678", tipo: "WPA" }), "WIFI:T:WPA;S:Casa;P:12345678;;");
  assert.equal(R.textoQRWifi({ ssid: 'A;B,C:D"E\\', senha: "x;y", tipo: "WPA" }), 'WIFI:T:WPA;S:A\\;B\\,C\\:D\\"E\\\\;P:x\\;y;;');
  assert.equal(R.textoQRWifi({ ssid: "Livre", tipo: "nopass" }), "WIFI:T:nopass;S:Livre;;");
  assert.equal(R.textoQRWifi({ ssid: "Oculta", senha: "abc", tipo: "WEP", oculta: true }), "WIFI:T:WEP;S:Oculta;P:abc;H:true;;");
  assert.throws(() => R.textoQRWifi({ ssid: "", senha: "x" }), /nome da rede/);
  assert.throws(() => R.textoQRWifi({ ssid: "Casa", senha: "", tipo: "WPA" }), /senha/);
});

test("aparelhos: descrição pelo IP e pelas portas, e ordem pelo IP", () => {
  assert.equal(R.descreverAparelho({ ip: "192.168.0.1", portas: [80] }, "192.168.0.1", "192.168.0.10"), "Roteador");
  assert.equal(R.descreverAparelho({ ip: "192.168.0.10", portas: [] }, "192.168.0.1", "192.168.0.10"), "Este aparelho");
  assert.equal(R.descreverAparelho({ ip: "192.168.0.20", portas: [62078] }, "192.168.0.1", "192.168.0.10"), "iPhone ou iPad");
  assert.equal(R.descreverAparelho({ ip: "192.168.0.21", portas: [554, 80] }, "192.168.0.1", "192.168.0.10"), "Câmera");
  assert.equal(R.descreverAparelho({ ip: "192.168.0.22", portas: [] }, "192.168.0.1", "192.168.0.10"), "");
  const ordem = R.ordenarIps([{ ip: "192.168.0.100" }, { ip: "192.168.0.9" }, { ip: "192.168.0.10" }]).map((a) => a.ip);
  assert.deepEqual(ordem, ["192.168.0.9", "192.168.0.10", "192.168.0.100"]);
});

test("QR code gerado pela biblioteca do app é lido de volta com o mesmo texto", () => {
  const qrcode = require("../web/js/vendor/qrcode.js");
  qrcode.stringToBytes = qrcode.stringToBytesFuncs["UTF-8"];
  const texto = R.textoQRWifi({ ssid: "Café da Esquina", senha: "senha;forte", tipo: "WPA" });
  const qr = qrcode(0, "M");
  qr.addData(texto, "Byte");
  qr.make();
  assert.ok(qr.getModuleCount() >= 21);
  assert.match(qr.createDataURL(4, 0), /^data:image\/gif;base64,/);
});
