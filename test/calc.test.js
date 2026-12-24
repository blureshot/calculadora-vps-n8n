"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../calc.js");

test("redondea al siguiente tamaño de la lista", () => {
  assert.equal(C.redondearPaso(1.9, C.PASOS_RAM), 2);
  assert.equal(C.redondearPaso(2, C.PASOS_RAM), 2);
  assert.equal(C.redondearPaso(2.01, C.PASOS_RAM), 4);
  assert.equal(C.redondearPaso(0.3, C.PASOS_VCPU), 1);
});

test("por encima del último paso usa múltiplos del último", () => {
  assert.equal(C.redondearPaso(300, C.PASOS_RAM), 512);
});

test("n8n solo con valores por defecto: 2 vCPU y 4 GB", () => {
  const r = C.calcular({});
  assert.equal(r.vcpu, 2);
  assert.equal(r.ramGB, 4);
  assert.equal(r.discoGB, 20);
  assert.equal(r.sistema, "Linux");
});

test("el margen de RAM se suma antes de redondear", () => {
  const sin = C.calcular({ margenRam: 0 });
  const con = C.calcular({ margenRam: 25 });
  assert.ok(Math.abs(con.margenRamGB - sin.usoRamGB * 0.25) < 1e-9);
  assert.ok(con.ramGB >= sin.ramGB);
});

test("modo cola añade workers y Redis", () => {
  const r = C.calcular({ workers: 2, concurrencia: 10, peso: "medio" });
  const nombres = r.partes.map((p) => p.nombre);
  assert.ok(nombres.includes("Redis (modo cola)"));
  const w = r.partes.find((p) => p.nombre.startsWith("n8n workers"));
  const S = C.SUPUESTOS;
  assert.equal(w.ramMB, 2 * (S.n8nWorker.ramMB + 10 * S.peso.medio.ramPorEjecMB));
});

test("en modo normal las ejecuciones pesan en el proceso principal", () => {
  const S = C.SUPUESTOS;
  const r = C.calcular({ workers: 0, concurrencia: 8, peso: "pesado" });
  const main = r.partes.find((p) => p.nombre === "n8n (proceso principal)");
  assert.equal(main.ramMB, S.n8nPrincipal.ramMB + 8 * S.peso.pesado.ramPorEjecMB);
});

test("más workers nunca bajan la recomendación", () => {
  let antes = C.calcular({ workers: 1 });
  for (let w = 2; w <= 12; w++) {
    const r = C.calcular({ workers: w });
    assert.ok(r.ramGB >= antes.ramGB && r.vcpu >= antes.vcpu, "workers=" + w);
    antes = r;
  }
});

test("historial: n8n guarda como máximo 10 000 ejecuciones por defecto", () => {
  assert.equal(C.ejecucionesGuardadas(1000, 14, 10000), 10000);
  assert.equal(C.ejecucionesGuardadas(100, 14, 10000), 1400);
  assert.equal(C.ejecucionesGuardadas(1000, 14, 0), 14000);
});

test("el disco del historial depende del peso de las ejecuciones", () => {
  const ligero = C.calcular({ peso: "ligero", ejecucionesDia: 5000, maxGuardadas: 0, diasHistorial: 30 });
  const pesado = C.calcular({ peso: "pesado", ejecucionesDia: 5000, maxGuardadas: 0, diasHistorial: 30 });
  assert.ok(pesado.usoDiscoGB > ligero.usoDiscoGB);
  const pg = pesado.partes.find((p) => p.nombre === "PostgreSQL e historial");
  assert.ok(Math.abs(pg.discoGB - (1 + 150000 * 400 / 1024 / 1024)) < 1e-9);
});

test("Coolify impone su mínimo de 2 vCPU y 2 GB", () => {
  const r = C.calcular({ n8n: false, coolify: true, margenRam: 0 });
  assert.ok(r.vcpu >= 2);
  assert.ok(r.ramGB >= 2);
  assert.ok(r.partes.some((p) => p.nombre === "Coolify"));
});

test("MetaTrader en Windows cambia la base del sistema", () => {
  const r = C.calcular({ n8n: false, terminales: 3 });
  assert.equal(r.sistema, "Windows");
  assert.ok(r.partes.some((p) => p.nombre === "Windows Server"));
  assert.ok(!r.partes.some((p) => p.nombre === "Docker"));
  assert.ok(r.discoGB >= 40);
  assert.equal(r.traficoGBMes, 3 * C.SUPUESTOS.terminalMT.traficoGBMes);
});

test("MetaTrader con Wine se queda en Linux y usa menos RAM", () => {
  const win = C.calcular({ n8n: false, terminales: 4, sistemaMT: "windows" });
  const wine = C.calcular({ n8n: false, terminales: 4, sistemaMT: "wine" });
  assert.equal(wine.sistema, "Linux");
  assert.ok(wine.usoRamGB < win.usoRamGB);
});

test("tráfico mensual: entrada y salida de cada ejecución más el de tus apps", () => {
  const r = C.calcular({ peso: "medio", ejecucionesDia: 1000, traficoAppsGB: 50 });
  const esperado = 1000 * 30 * 50 * 2 / 1024 / 1024 + 50;
  assert.equal(r.traficoGBMes, Math.ceil(esperado * 10) / 10);
});

test("entradas raras se corrigen en lugar de romper el cálculo", () => {
  const r = C.calcular({ workers: -3, concurrencia: "abc", peso: "enorme", contenedores: "7", tamanoContenedor: "xl" });
  assert.equal(r.entrada.workers, 0);
  assert.equal(r.entrada.concurrencia, C.DEFECTO.concurrencia);
  assert.equal(r.entrada.peso, "medio");
  assert.equal(r.entrada.contenedores, 7);
  assert.equal(r.entrada.tamanoContenedor, "mediano");
  assert.ok(Number.isFinite(r.ramGB) && r.ramGB > 0);
});

test("el disco incluye un 30 % libre", () => {
  const r = C.calcular({ n8n: false, contenedores: 20, tamanoContenedor: "grande" });
  assert.ok(r.discoGB >= r.usoDiscoGB * 1.3);
});
