(function () {
  "use strict";
  var form = document.getElementById("form");
  var $ = function (id) { return document.getElementById(id); };

  function gb(v) {
    if (v < 1) return Math.round(v * 1024) + " MB";
    return (Math.round(v * 10) / 10).toString().replace(".", ",") + " GB";
  }
  function cpu(v) { return (Math.round(v * 100) / 100).toString().replace(".", ","); }

  function leer() {
    var f = form.elements;
    return {
      n8n: f.n8n.checked,
      workers: f.workers.value,
      concurrencia: f.concurrencia.value,
      peso: f.peso.value,
      ejecucionesDia: f.ejecucionesDia.value,
      diasHistorial: f.diasHistorial.value,
      maxGuardadas: f.maxGuardadas.value,
      coolify: f.coolify.checked,
      contenedores: f.contenedores.value,
      tamanoContenedor: f.tamanoContenedor.value,
      traficoAppsGB: f.traficoAppsGB.value,
      terminales: f.terminales.value,
      sistemaMT: f.sistemaMT.value,
      margenRam: f.margenRam.value
    };
  }

  function guardarEnUrl(e) {
    var p = new URLSearchParams();
    Object.keys(e).forEach(function (k) {
      if (String(e[k]) !== String(CalcVPS.DEFECTO[k])) p.set(k, e[k]);
    });
    var q = p.toString();
    history.replaceState(null, "", q ? "?" + q : location.pathname);
  }

  function cargarDeUrl() {
    var p = new URLSearchParams(location.search);
    p.forEach(function (v, k) {
      var el = form.elements[k];
      if (!el) return;
      if (el.type === "checkbox") el.checked = v === "true";
      else el.value = v;
    });
  }

  function pintar() {
    var e = leer();
    var r = CalcVPS.calcular(e);
    $("margenOut").textContent = r.entrada.margenRam;
    $("concLabel").textContent = r.entrada.workers > 0 ? "por worker" : "en el proceso principal";
    form.querySelectorAll("fieldset:first-of-type .row").forEach(function (row) {
      row.classList.toggle("off", !r.entrada.n8n);
    });

    $("rVcpu").textContent = r.vcpu;
    $("rRam").textContent = r.ramGB + " GB";
    $("rDisco").textContent = r.discoGB + " GB";
    $("rTrafico").textContent = gb(Math.max(r.traficoGBMes, 0.1));
    $("rSistema").textContent = r.sistema;
    $("rResumen").textContent = "Uso estimado " + gb(r.usoRamGB) + " de RAM, " + gb(r.margenRamGB) + " de margen.";

    var filas = r.partes.map(function (p) {
      return "<tr><td>" + p.nombre + "</td><td>" + gb(p.ramMB / 1024) + "</td><td>" + cpu(p.cpu) +
        "</td><td>" + (p.discoGB ? gb(p.discoGB) : "") + "</td></tr>";
    });
    $("desglose").innerHTML = filas.join("");
    $("totales").innerHTML = "<tr><td>Total sin margen</td><td>" + gb(r.usoRamGB) + "</td><td>" + cpu(r.usoCpu) +
      "</td><td>" + gb(r.usoDiscoGB) + "</td></tr>";
    guardarEnUrl(r.entrada);
  }

  cargarDeUrl();
  form.addEventListener("input", pintar);
  form.addEventListener("change", pintar);
  pintar();
})();
