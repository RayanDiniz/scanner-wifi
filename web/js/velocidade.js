// Teste de velocidade e de latência pela internet, usando o servidor público de teste da Cloudflare
// (speed.cloudflare.com), que não pede conta nem chave. Funciona no navegador, no Android e no desktop.
// Usado pelo app (window.Velocidade). A conta de Mbps fica em rede.js.
(function (raiz) {
  "use strict";

  const SERVIDOR = "https://speed.cloudflare.com";
  const LIMITE_BYTES = 100 * 1024 * 1024; // o teste para ao chegar em 100 MB baixados (protege o plano de dados)
  const DURACAO_MS = 8000;
  const CONEXOES = 3;

  const agora = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
  const Rede = raiz.Rede;

  function aleatorio() {
    return Math.random().toString(36).slice(2);
  }

  // Latência pela internet: tempo de pedidos vazios, descartando o primeiro (abre a conexão).
  async function latencia(vezes = 8, sinal) {
    const tempos = [];
    for (let i = 0; i <= vezes; i++) {
      const t0 = agora();
      const r = await fetch(`${SERVIDOR}/__down?bytes=0&r=${aleatorio()}`, { cache: "no-store", signal: sinal });
      await r.arrayBuffer();
      if (i > 0) tempos.push(agora() - t0);
    }
    return tempos;
  }

  // Download: 3 conexões em paralelo lendo um arquivo grande, por até 8 s ou 100 MB.
  // O primeiro segundo fica fora da conta (a conexão ainda está acelerando).
  async function download(aoMedir, sinal) {
    const controle = new AbortController();
    const parar = () => controle.abort();
    if (sinal) sinal.addEventListener("abort", parar, { once: true });
    const inicio = agora();
    let total = 0, base = 0, tBase = null;
    const medir = () => {
      const t = agora();
      if (tBase === null && t - inicio >= 1000) { tBase = t; base = total; }
      if (tBase !== null && t > tBase) aoMedir && aoMedir(Rede.mbps(total - base, t - tBase));
      if (t - inicio >= DURACAO_MS || total >= LIMITE_BYTES) controle.abort();
    };
    const relogio = setInterval(medir, 200);
    async function uma() {
      while (!controle.signal.aborted) {
        const r = await fetch(`${SERVIDOR}/__down?bytes=25000000&r=${aleatorio()}`, { cache: "no-store", signal: controle.signal });
        const leitor = r.body.getReader();
        for (;;) {
          const { done, value } = await leitor.read();
          if (done) break;
          total += value.byteLength;
        }
      }
    }
    try {
      await Promise.all(Array.from({ length: CONEXOES }, () => uma().catch((e) => { if (!controle.signal.aborted) throw e; })));
    } finally {
      clearInterval(relogio);
      if (sinal) sinal.removeEventListener("abort", parar);
    }
    if (sinal && sinal.aborted) throw new DOMException("Cancelado", "AbortError");
    const fim = agora();
    const resultado = tBase !== null && fim > tBase ? Rede.mbps(total - base, fim - tBase) : Rede.mbps(total, fim - inicio);
    return { mbps: resultado, bytes: total };
  }

  // Upload: envia blocos em 3 conexões por até 8 s. O bloco cresce enquanto o envio for rápido.
  // O pedido vai como "no-cors" com texto simples, então o navegador não precisa de permissão extra do servidor.
  async function upload(aoMedir, sinal) {
    const inicio = agora();
    let total = 0, enviados = 0;
    const blocos = new Map();
    const bloco = (tamanho) => {
      if (!blocos.has(tamanho)) {
        const dados = new Uint8Array(tamanho);
        for (let i = 0; i < tamanho; i += 4096) dados[i] = (i / 4096) & 255;
        blocos.set(tamanho, dados);
      }
      return blocos.get(tamanho);
    };
    async function uma() {
      let tamanho = 256 * 1024;
      while (agora() - inicio < DURACAO_MS && enviados < LIMITE_BYTES) {
        if (sinal && sinal.aborted) throw new DOMException("Cancelado", "AbortError");
        const t0 = agora();
        enviados += tamanho;
        await fetch(`${SERVIDOR}/__up?r=${aleatorio()}`, {
          method: "POST", mode: "no-cors", cache: "no-store", body: bloco(tamanho),
          headers: { "Content-Type": "text/plain" }, signal: sinal,
        });
        const gasto = agora() - t0;
        total += tamanho;
        aoMedir && aoMedir(Rede.mbps(total, agora() - inicio));
        if (gasto < 1000 && tamanho < 8 * 1024 * 1024) tamanho *= 2;
      }
    }
    await Promise.all(Array.from({ length: CONEXOES }, uma));
    return { mbps: Rede.mbps(total, agora() - inicio), bytes: total };
  }

  // Teste completo: latência, download e upload. aoMudar(fase, valor) atualiza a tela.
  async function testar(aoMudar, sinal) {
    aoMudar("latencia", null);
    const tempos = await latencia(8, sinal);
    const lat = Rede.estatistica(tempos, tempos.length);
    aoMudar("latencia", lat);
    aoMudar("download", 0);
    const down = await download((v) => aoMudar("download", v), sinal);
    aoMudar("download", down.mbps);
    aoMudar("upload", 0);
    const up = await upload((v) => aoMudar("upload", v), sinal);
    aoMudar("upload", up.mbps);
    return { latencia: Rede.mediana(tempos), jitter: lat.jitter, download: down.mbps, upload: up.mbps, bytes: down.bytes + up.bytes };
  }

  raiz.Velocidade = { SERVIDOR, latencia, download, upload, testar };
})(typeof window !== "undefined" ? window : globalThis);
