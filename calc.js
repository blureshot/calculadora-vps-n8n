/*
 * Fórmulas de la calculadora. Sin dependencias.
 * Funciona en el navegador (window.CalcVPS) y en Node (require).
 *
 * Todas las cifras de SUPUESTOS son puntos de partida, no mediciones
 * oficiales. Las que vienen de documentación pública llevan la fuente.
 * Para afinar, mide tu servidor con `docker stats` y cambia estos valores.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.CalcVPS = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var SUPUESTOS = {
    linux: { ramMB: 512, cpu: 0.25, discoGB: 10 },
    docker: { ramMB: 256 },
    // Microsoft: 2 GB mínimo y 4 GB recomendados con escritorio; 32 GB de disco como mínimo absoluto.
    windows: { ramMB: 4096, cpu: 1, discoGB: 40 },
    wine: { ramMB: 256 },
    // Coolify pide 2 núcleos, 2 GB de RAM y 10 GB de disco para funcionar (docs de Coolify).
    coolify: { ramMB: 1024, cpu: 1, discoGB: 10, minimoVcpu: 2, minimoRamGB: 2 },
    n8nPrincipal: { ramMB: 512, cpu: 0.5, discoGB: 2 },
    n8nWorker: { ramMB: 384, discoGB: 0 },
    postgres: { ramMB: 512, cpu: 0.25, discoGB: 1 },
    redis: { ramMB: 128, cpu: 0.1 },
    // Memoria por ejecución simultánea, CPU por worker y tamaño guardado por ejecución.
    peso: {
      ligero: { ramPorEjecMB: 16, cpuWorker: 0.25, kbPorEjec: 10 },
      medio: { ramPorEjecMB: 48, cpuWorker: 0.5, kbPorEjec: 50 },
      pesado: { ramPorEjecMB: 160, cpuWorker: 1, kbPorEjec: 400 }
    },
    contenedor: {
      pequeno: { ramMB: 256, cpu: 0.25, discoGB: 1 },
      mediano: { ramMB: 512, cpu: 0.5, discoGB: 3 },
      grande: { ramMB: 1024, cpu: 1, discoGB: 8 }
    },
    terminalMT: { ramMB: 512, cpu: 0.5, discoGB: 2, traficoGBMes: 3 },
    // n8n borra ejecuciones con más de 336 h (14 días) o por encima de 10 000 guardadas (docs de n8n).
    n8nRetencionDias: 14,
    n8nMaxGuardadas: 10000,
    reservaDisco: 0.3,
    margenCpu: 0.2
  };

  var PASOS_RAM = [1, 2, 4, 6, 8, 12, 16, 24, 32, 48, 64, 96, 128, 192, 256];
  var PASOS_VCPU = [1, 2, 4, 6, 8, 12, 16, 24, 32, 48, 64];
  var PASOS_DISCO = [20, 40, 60, 80, 120, 160, 240, 320, 480, 640, 960, 1280, 1920, 2560];

  function redondearPaso(valor, pasos) {
    for (var i = 0; i < pasos.length; i++) if (valor <= pasos[i] + 1e-9) return pasos[i];
    var ultimo = pasos[pasos.length - 1];
    return Math.ceil(valor / ultimo) * ultimo;
  }

  function entero(v, def, min, max) {
    var n = Math.floor(Number(v));
    if (!isFinite(n)) n = def;
    if (min !== undefined && n < min) n = min;
    if (max !== undefined && n > max) n = max;
    return n;
  }

  function numero(v, def, min) {
    var n = Number(v);
    if (!isFinite(n)) n = def;
    if (min !== undefined && n < min) n = min;
    return n;
  }

  var DEFECTO = {
    n8n: true,
    workers: 0,
    concurrencia: 5,
    peso: "medio",
    ejecucionesDia: 1000,
    diasHistorial: SUPUESTOS.n8nRetencionDias,
    maxGuardadas: SUPUESTOS.n8nMaxGuardadas,
    coolify: false,
    contenedores: 0,
    tamanoContenedor: "mediano",
    traficoAppsGB: 0,
    terminales: 0,
    sistemaMT: "windows",
    margenRam: 25
  };

  function normalizar(e) {
    e = e || {};
    var o = {};
    o.n8n = e.n8n === undefined ? DEFECTO.n8n : !!e.n8n;
    o.workers = entero(e.workers, DEFECTO.workers, 0, 64);
    o.concurrencia = entero(e.concurrencia, DEFECTO.concurrencia, 1, 200);
    o.peso = SUPUESTOS.peso[e.peso] ? e.peso : DEFECTO.peso;
    o.ejecucionesDia = entero(e.ejecucionesDia, DEFECTO.ejecucionesDia, 0);
    o.diasHistorial = entero(e.diasHistorial, DEFECTO.diasHistorial, 0, 3650);
    o.maxGuardadas = entero(e.maxGuardadas, DEFECTO.maxGuardadas, 0);
    o.coolify = !!e.coolify;
    o.contenedores = entero(e.contenedores, DEFECTO.contenedores, 0, 500);
    o.tamanoContenedor = SUPUESTOS.contenedor[e.tamanoContenedor] ? e.tamanoContenedor : DEFECTO.tamanoContenedor;
    o.traficoAppsGB = numero(e.traficoAppsGB, DEFECTO.traficoAppsGB, 0);
    o.terminales = entero(e.terminales, DEFECTO.terminales, 0, 200);
    o.sistemaMT = e.sistemaMT === "wine" ? "wine" : "windows";
    o.margenRam = numero(e.margenRam, DEFECTO.margenRam, 0);
    return o;
  }

  /* Ejecuciones que n8n tiene guardadas a la vez. maxGuardadas = 0 significa sin límite. */
  function ejecucionesGuardadas(porDia, dias, maxGuardadas) {
    var total = porDia * dias;
    return maxGuardadas > 0 ? Math.min(total, maxGuardadas) : total;
  }

  function calcular(entrada) {
    var e = normalizar(entrada);
    var S = SUPUESTOS;
    var partes = [];
    function sumar(nombre, ramMB, cpu, discoGB) {
      partes.push({ nombre: nombre, ramMB: ramMB || 0, cpu: cpu || 0, discoGB: discoGB || 0 });
    }

    var usaWindows = e.terminales > 0 && e.sistemaMT === "windows";
    var hayDocker = e.n8n || e.coolify || e.contenedores > 0;

    if (usaWindows) sumar("Windows Server", S.windows.ramMB, S.windows.cpu, S.windows.discoGB);
    else sumar("Sistema Linux", S.linux.ramMB, S.linux.cpu, S.linux.discoGB);
    if (hayDocker) sumar("Docker", S.docker.ramMB, 0, 0);

    var traficoGB = 0;
    var p = S.peso[e.peso];
    if (e.n8n) {
      var modoCola = e.workers > 0;
      var ejecEnPrincipal = modoCola ? 0 : e.concurrencia;
      sumar("n8n (proceso principal)", S.n8nPrincipal.ramMB + ejecEnPrincipal * p.ramPorEjecMB,
        S.n8nPrincipal.cpu + (modoCola ? 0 : p.cpuWorker), S.n8nPrincipal.discoGB);
      if (modoCola) {
        sumar("n8n workers (" + e.workers + ")",
          e.workers * (S.n8nWorker.ramMB + e.concurrencia * p.ramPorEjecMB), e.workers * p.cpuWorker, 0);
        sumar("Redis (modo cola)", S.redis.ramMB, S.redis.cpu, 0);
      }
      var guardadas = ejecucionesGuardadas(e.ejecucionesDia, e.diasHistorial, e.maxGuardadas);
      var historialGB = guardadas * p.kbPorEjec / 1024 / 1024;
      sumar("PostgreSQL e historial", S.postgres.ramMB, S.postgres.cpu, S.postgres.discoGB + historialGB);
      traficoGB += e.ejecucionesDia * 30 * p.kbPorEjec * 2 / 1024 / 1024;
    }

    if (e.coolify) sumar("Coolify", S.coolify.ramMB, S.coolify.cpu, S.coolify.discoGB);

    if (e.contenedores > 0) {
      var c = S.contenedor[e.tamanoContenedor];
      sumar("Contenedores (" + e.contenedores + ")", e.contenedores * c.ramMB, e.contenedores * c.cpu, e.contenedores * c.discoGB);
    }
    traficoGB += e.traficoAppsGB;

    if (e.terminales > 0) {
      if (e.sistemaMT === "wine") sumar("Wine", S.wine.ramMB, 0, 0);
      var t = S.terminalMT;
      sumar("MetaTrader (" + e.terminales + ")", e.terminales * t.ramMB, e.terminales * t.cpu, e.terminales * t.discoGB);
      traficoGB += e.terminales * t.traficoGBMes;
    }

    var ramMB = 0, cpu = 0, discoGB = 0;
    partes.forEach(function (x) { ramMB += x.ramMB; cpu += x.cpu; discoGB += x.discoGB; });

    var ramConMargenGB = ramMB / 1024 * (1 + e.margenRam / 100);
    var cpuConMargen = cpu * (1 + S.margenCpu);
    var discoConReserva = discoGB * (1 + S.reservaDisco);

    var ramGB = redondearPaso(ramConMargenGB, PASOS_RAM);
    var vcpu = redondearPaso(cpuConMargen, PASOS_VCPU);
    if (e.coolify) {
      ramGB = Math.max(ramGB, S.coolify.minimoRamGB);
      vcpu = Math.max(vcpu, S.coolify.minimoVcpu);
    }

    return {
      entrada: e,
      partes: partes,
      usoRamGB: ramMB / 1024,
      margenRamGB: ramConMargenGB - ramMB / 1024,
      usoCpu: cpu,
      usoDiscoGB: discoGB,
      ramGB: ramGB,
      vcpu: vcpu,
      discoGB: redondearPaso(discoConReserva, PASOS_DISCO),
      traficoGBMes: Math.ceil(traficoGB * 10) / 10,
      sistema: usaWindows ? "Windows" : "Linux"
    };
  }

  return {
    SUPUESTOS: SUPUESTOS,
    DEFECTO: DEFECTO,
    PASOS_RAM: PASOS_RAM,
    PASOS_VCPU: PASOS_VCPU,
    PASOS_DISCO: PASOS_DISCO,
    redondearPaso: redondearPaso,
    ejecucionesGuardadas: ejecucionesGuardadas,
    normalizar: normalizar,
    calcular: calcular
  };
});
