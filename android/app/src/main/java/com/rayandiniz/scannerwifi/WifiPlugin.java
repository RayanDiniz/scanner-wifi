package com.rayandiniz.scannerwifi;

import android.Manifest;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.location.LocationManager;
import android.net.ConnectivityManager;
import android.net.LinkAddress;
import android.net.LinkProperties;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.RouteInfo;
import android.net.wifi.ScanResult;
import android.net.wifi.WifiInfo;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import androidx.core.content.ContextCompat;
import androidx.core.location.LocationManagerCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.ConnectException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Ferramentas de Wi-Fi do app: busca as redes por perto, mostra a rede ligada, faz ping (ICMP, pelo
 * ping do próprio Android) e procura os aparelhos da rede local. Nada sai do aparelho e nada é guardado.
 */
@CapacitorPlugin(
    name = "Wifi",
    permissions = {
        @Permission(alias = "localizacao", strings = { Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION }),
        @Permission(alias = "redesProximas", strings = { Manifest.permission.NEARBY_WIFI_DEVICES })
    }
)
public class WifiPlugin extends Plugin {

    private static final Pattern IPV4 = Pattern.compile("^(\\d{1,3})\\.(\\d{1,3})\\.(\\d{1,3})\\.(\\d{1,3})$");
    private static final Pattern DOMINIO = Pattern.compile("^(?=.{1,253}$)([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?\\.)+[A-Za-z]{2,63}$");
    private static final Pattern TEMPO = Pattern.compile("time=([0-9.]+)\\s*ms");
    private static final int[] PORTAS = { 80, 443, 22, 62078, 445, 554, 8008, 53, 139, 8080 };

    private final ExecutorService fila = Executors.newCachedThreadPool();
    private final AtomicBoolean procurandoAparelhos = new AtomicBoolean(false);

    private WifiManager wifi() {
        return (WifiManager) getContext().getApplicationContext().getSystemService(Context.WIFI_SERVICE);
    }

    private boolean tem(String permissao) {
        return ContextCompat.checkSelfPermission(getContext(), permissao) == PackageManager.PERMISSION_GRANTED;
    }

    // Do Android 13 em diante basta "dispositivos por perto"; antes disso a busca exige a localização precisa.
    private boolean podeBuscar() {
        if (Build.VERSION.SDK_INT >= 33) return tem(Manifest.permission.NEARBY_WIFI_DEVICES);
        return tem(Manifest.permission.ACCESS_FINE_LOCATION);
    }

    private String[] aliasesNecessarios() {
        if (Build.VERSION.SDK_INT >= 33) return new String[] { "redesProximas", "localizacao" };
        return new String[] { "localizacao" };
    }

    // ---------- Redes por perto ----------

    @PluginMethod
    public void buscarRedes(PluginCall call) {
        if (!podeBuscar()) {
            requestPermissionForAliases(aliasesNecessarios(), call, "depoisDaPermissao");
            return;
        }
        buscar(call);
    }

    @PermissionCallback
    private void depoisDaPermissao(PluginCall call) {
        if (podeBuscar()) buscar(call);
        else call.reject("Sem permissão para ver as redes Wi-Fi.", "SEM_PERMISSAO");
    }

    private void buscar(PluginCall call) {
        WifiManager w = wifi();
        if (w == null) {
            call.reject("Este aparelho não tem Wi-Fi.", "SEM_WIFI");
            return;
        }
        if (!w.isWifiEnabled() && !w.isScanAlwaysAvailable()) {
            call.reject("O Wi-Fi está desligado.", "WIFI_DESLIGADO");
            return;
        }
        if (Build.VERSION.SDK_INT < 33) {
            LocationManager lm = (LocationManager) getContext().getSystemService(Context.LOCATION_SERVICE);
            if (lm != null && !LocationManagerCompat.isLocationEnabled(lm)) {
                call.reject("A localização está desligada.", "LOCALIZACAO_DESLIGADA");
                return;
            }
        }

        final AtomicBoolean respondido = new AtomicBoolean(false);
        final Handler principal = new Handler(Looper.getMainLooper());
        final Context ctx = getContext().getApplicationContext();
        final BroadcastReceiver[] receptor = new BroadcastReceiver[1];
        final Runnable[] tempoEsgotado = new Runnable[1];

        receptor[0] = new BroadcastReceiver() {
            @Override
            public void onReceive(Context c, Intent intent) {
                if (!respondido.compareAndSet(false, true)) return;
                principal.removeCallbacks(tempoEsgotado[0]);
                try { ctx.unregisterReceiver(this); } catch (Exception ignorado) { }
                boolean novo = intent.getBooleanExtra(WifiManager.EXTRA_RESULTS_UPDATED, false);
                responder(call, !novo);
            }
        };
        tempoEsgotado[0] = () -> {
            if (!respondido.compareAndSet(false, true)) return;
            try { ctx.unregisterReceiver(receptor[0]); } catch (Exception ignorado) { }
            responder(call, true);
        };

        ContextCompat.registerReceiver(ctx, receptor[0], new IntentFilter(WifiManager.SCAN_RESULTS_AVAILABLE_ACTION), ContextCompat.RECEIVER_NOT_EXPORTED);
        boolean iniciou;
        try {
            iniciou = w.startScan(); // o Android limita a 4 buscas a cada 2 minutos; além disso devolve false
        } catch (SecurityException e) {
            iniciou = false;
        }
        if (!iniciou) {
            principal.post(tempoEsgotado[0]); // responde com a última lista que o sistema tem
        } else {
            principal.postDelayed(tempoEsgotado[0], 10000);
        }
    }

    private static int larguraMhz(int codigo) {
        switch (codigo) {
            case ScanResult.CHANNEL_WIDTH_40MHZ: return 40;
            case ScanResult.CHANNEL_WIDTH_80MHZ: return 80;
            case ScanResult.CHANNEL_WIDTH_160MHZ: return 160;
            case ScanResult.CHANNEL_WIDTH_80MHZ_PLUS_MHZ: return 160;
            case 5: return 320; // CHANNEL_WIDTH_320MHZ (Android 13)
            default: return 20;
        }
    }

    @SuppressWarnings("deprecation")
    private void responder(PluginCall call, boolean doCache) {
        try {
            WifiManager w = wifi();
            List<ScanResult> lista;
            try {
                lista = w.getScanResults();
            } catch (SecurityException e) {
                call.reject("Sem permissão para ver as redes Wi-Fi.", "SEM_PERMISSAO");
                return;
            }
            JSArray redes = new JSArray();
            long agoraUs = SystemClock.elapsedRealtime() * 1000L;
            for (ScanResult r : lista) {
                JSObject o = new JSObject();
                o.put("ssid", r.SSID == null ? "" : r.SSID);
                o.put("bssid", r.BSSID == null ? "" : r.BSSID.toLowerCase());
                o.put("frequencia", r.frequency);
                o.put("nivel", r.level);
                o.put("largura", larguraMhz(r.channelWidth));
                o.put("centro0", r.centerFreq0);
                o.put("capacidades", r.capabilities == null ? "" : r.capabilities);
                if (Build.VERSION.SDK_INT >= 30) o.put("padrao", r.getWifiStandard());
                o.put("idadeSegundos", Math.max(0, (agoraUs - r.timestamp) / 1000000L));
                redes.put(o);
            }

            JSObject resposta = new JSObject();
            resposta.put("redes", redes);
            resposta.put("doCache", doCache);

            WifiInfo info = w.getConnectionInfo();
            if (info != null && info.getNetworkId() != -1 || (info != null && info.getBSSID() != null && !"02:00:00:00:00:00".equals(info.getBSSID()))) {
                JSObject c = new JSObject();
                String ssid = info.getSSID();
                c.put("ssid", ssid == null || "<unknown ssid>".equals(ssid) ? "" : ssid.replaceAll("^\"|\"$", ""));
                String bssid = info.getBSSID();
                c.put("bssid", bssid == null || "02:00:00:00:00:00".equals(bssid) ? "" : bssid.toLowerCase());
                c.put("nivel", info.getRssi());
                c.put("frequencia", info.getFrequency());
                c.put("velocidade", info.getLinkSpeed());
                resposta.put("conectada", c);
            }
            JSObject rede = dadosDaRede();
            if (rede != null) resposta.put("rede", rede);
            call.resolve(resposta);
        } catch (Exception e) {
            call.reject("Não consegui ler as redes: " + e.getMessage(), "ERRO");
        }
    }

    // IP do celular, tamanho da rede (prefixo), roteador (gateway) e DNS da rede Wi-Fi ligada.
    @SuppressWarnings("deprecation")
    private JSObject dadosDaRede() {
        ConnectivityManager cm = (ConnectivityManager) getContext().getSystemService(Context.CONNECTIVITY_SERVICE);
        if (cm == null) return null;
        for (Network n : cm.getAllNetworks()) {
            NetworkCapabilities cap = cm.getNetworkCapabilities(n);
            if (cap == null || !cap.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) continue;
            LinkProperties lp = cm.getLinkProperties(n);
            if (lp == null) continue;
            JSObject o = new JSObject();
            for (LinkAddress la : lp.getLinkAddresses()) {
                if (la.getAddress() instanceof Inet4Address) {
                    o.put("ip", la.getAddress().getHostAddress());
                    o.put("prefixo", la.getPrefixLength());
                }
            }
            for (RouteInfo rota : lp.getRoutes()) {
                InetAddress gw = rota.getGateway();
                if (rota.isDefaultRoute() && gw instanceof Inet4Address && !gw.isAnyLocalAddress()) {
                    o.put("gateway", gw.getHostAddress());
                    break;
                }
            }
            JSArray dns = new JSArray();
            for (InetAddress d : lp.getDnsServers()) dns.put(d.getHostAddress());
            o.put("dns", dns);
            if (o.has("ip")) return o;
        }
        return null;
    }

    // ---------- Ping ----------

    private static boolean destinoValido(String s) {
        Matcher m = IPV4.matcher(s);
        if (m.matches()) {
            for (int i = 1; i <= 4; i++) if (Integer.parseInt(m.group(i)) > 255) return false;
            return true;
        }
        return DOMINIO.matcher(s).matches();
    }

    @PluginMethod
    public void ping(PluginCall call) {
        final String destino = call.getString("destino", "").trim();
        final int quantidade = Math.max(1, Math.min(20, call.getInt("quantidade", 10)));
        if (!destinoValido(destino)) {
            call.reject("Endereço inválido.", "DESTINO_INVALIDO");
            return;
        }
        fila.execute(() -> {
            Process p = null;
            try {
                // O destino já foi conferido (só IPv4 ou domínio): vai como argumento, sem passar por shell.
                p = new ProcessBuilder("/system/bin/ping", "-c", String.valueOf(quantidade), "-i", "0.5", "-W", "2", destino)
                    .redirectErrorStream(true)
                    .start();
                JSArray tempos = new JSArray();
                StringBuilder saida = new StringBuilder();
                try (BufferedReader leitor = new BufferedReader(new InputStreamReader(p.getInputStream()))) {
                    String linha;
                    while ((linha = leitor.readLine()) != null) {
                        if (saida.length() < 4000) saida.append(linha).append('\n');
                        Matcher m = TEMPO.matcher(linha);
                        if (m.find()) tempos.put(Double.parseDouble(m.group(1)));
                    }
                }
                if (!p.waitFor(quantidade * 3L + 5, TimeUnit.SECONDS)) p.destroy();
                JSObject r = new JSObject();
                r.put("tempos", tempos);
                r.put("enviados", quantidade);
                r.put("recebidos", tempos.length());
                if (tempos.length() == 0) {
                    String texto = saida.toString().toLowerCase();
                    if (texto.contains("unknown host")) r.put("erro", "Não achei esse endereço.");
                    else if (texto.contains("network is unreachable")) r.put("erro", "Sem conexão com a rede.");
                }
                call.resolve(r);
            } catch (Exception e) {
                if (p != null) p.destroy();
                call.reject("Não consegui fazer o ping neste aparelho.", "PING_INDISPONIVEL");
            }
        });
    }

    // ---------- Aparelhos na rede ----------

    private static int ipParaInt(String ip) {
        String[] p = ip.split("\\.");
        return (Integer.parseInt(p[0]) << 24) | (Integer.parseInt(p[1]) << 16) | (Integer.parseInt(p[2]) << 8) | Integer.parseInt(p[3]);
    }

    private static String intParaIp(int n) {
        return ((n >>> 24) & 255) + "." + ((n >>> 16) & 255) + "." + ((n >>> 8) & 255) + "." + (n & 255);
    }

    // Um aparelho conta como presente se responder ao ping ou a uma tentativa de conexão (aceitar ou recusar já é resposta).
    private static List<Integer> testarAparelho(InetAddress endereco) {
        List<Integer> portas = new ArrayList<>();
        boolean vivo = false;
        try {
            vivo = endereco.isReachable(400);
        } catch (Exception ignorado) { }
        for (int porta : PORTAS) {
            try (Socket s = new Socket()) {
                s.connect(new InetSocketAddress(endereco, porta), vivo ? 150 : 250);
                portas.add(porta);
                vivo = true;
            } catch (ConnectException recusada) {
                vivo = true; // recusou: o aparelho está lá
            } catch (Exception semResposta) {
                // sem resposta nesta porta
            }
            if (!vivo && porta == 62078) break; // já testou as portas mais comuns sem resposta
        }
        if (!vivo) return null;
        return portas;
    }

    @PluginMethod
    public void buscarAparelhos(PluginCall call) {
        final JSObject rede = dadosDaRede();
        if (rede == null || !rede.has("ip")) {
            call.reject("O celular não está ligado numa rede Wi-Fi.", "SEM_WIFI");
            return;
        }
        if (!procurandoAparelhos.compareAndSet(false, true)) {
            call.reject("Já estou procurando.", "OCUPADO");
            return;
        }
        fila.execute(() -> {
            ExecutorService grupo = Executors.newFixedThreadPool(48);
            try {
                String meuIp = rede.getString("ip");
                String gateway = rede.has("gateway") ? rede.getString("gateway") : "";
                int prefixo = rede.getInteger("prefixo", 24);
                // Redes maiores que /24 são procuradas só no bloco /24 do próprio celular (até 254 endereços).
                int usar = Math.max(prefixo, 24);
                int mascara = usar == 32 ? -1 : ~((1 << (32 - usar)) - 1);
                int base = ipParaInt(meuIp) & mascara;
                int total = (1 << (32 - usar)) - 2;
                if (total < 1) total = 1;

                final AtomicInteger feitos = new AtomicInteger(0);
                final int totalFinal = total;
                List<Future<JSObject>> tarefas = new ArrayList<>();
                for (int i = 1; i <= total; i++) {
                    final String ip = intParaIp(base + i);
                    tarefas.add(grupo.submit(() -> {
                        try {
                            InetAddress end = InetAddress.getByName(ip);
                            List<Integer> portas = ip.equals(meuIp) ? new ArrayList<>() : testarAparelho(end);
                            if (portas == null) return null;
                            JSObject o = new JSObject();
                            o.put("ip", ip);
                            JSArray ps = new JSArray();
                            for (int p : portas) ps.put(p);
                            o.put("portas", ps);
                            return o;
                        } finally {
                            int n = feitos.incrementAndGet();
                            if (n % 8 == 0 || n == totalFinal) {
                                JSObject progresso = new JSObject();
                                progresso.put("feitos", n);
                                progresso.put("total", totalFinal);
                                notifyListeners("progressoAparelhos", progresso);
                            }
                        }
                    }));
                }
                List<JSObject> achados = new ArrayList<>();
                for (Future<JSObject> f : tarefas) {
                    try {
                        JSObject o = f.get(30, TimeUnit.SECONDS);
                        if (o != null) achados.add(o);
                    } catch (Exception ignorado) { }
                }
                // Nome pelo DNS reverso do roteador, quando ele sabe (muitos roteadores sabem o nome do DHCP).
                List<Future<String>> nomes = new ArrayList<>();
                for (JSObject o : achados) {
                    final String ip = o.getString("ip");
                    nomes.add(grupo.submit(() -> {
                        String nome = InetAddress.getByName(ip).getCanonicalHostName();
                        return nome == null || nome.equals(ip) ? "" : nome;
                    }));
                }
                JSArray aparelhos = new JSArray();
                for (int i = 0; i < achados.size(); i++) {
                    JSObject o = achados.get(i);
                    try {
                        String nome = nomes.get(i).get(2, TimeUnit.SECONDS);
                        if (!nome.isEmpty()) o.put("nome", nome);
                    } catch (Exception ignorado) { }
                    aparelhos.put(o);
                }
                JSObject r = new JSObject();
                r.put("aparelhos", aparelhos);
                r.put("meuIp", meuIp);
                r.put("gateway", gateway);
                r.put("faixa", intParaIp(base) + "/" + usar);
                call.resolve(r);
            } catch (Exception e) {
                call.reject("Não consegui procurar os aparelhos: " + e.getMessage(), "ERRO");
            } finally {
                grupo.shutdownNow();
                procurandoAparelhos.set(false);
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        fila.shutdownNow();
        super.handleOnDestroy();
    }
}
