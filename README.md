# Calculadora de VPS para n8n, Coolify, Docker y MetaTrader

Página: **https://blureshot.github.io/calculadora-vps-n8n/**

«¿Cuánta RAM necesita n8n?» no tiene una respuesta única: depende de cuántos workers uses, de cuántas ejecuciones coincidan y de lo que muevan tus workflows. Esta calculadora pide esos datos y devuelve los vCPU, la RAM, el disco NVMe y el tráfico mensual que conviene contratar, con el desglose por componente para que veas de dónde sale cada número.

Sirve para:

- **n8n** en modo normal o en modo cola con workers, Redis y PostgreSQL, incluido el historial de ejecuciones.
- **Coolify** como panel, con su mínimo de 2 núcleos y 2 GB de RAM.
- **Contenedores Docker** de tamaño pequeño, mediano o grande.
- **MetaTrader 4 y 5**: terminales en Windows Server o en Linux con Wine.

Es una página estática: HTML, CSS y JavaScript sin frameworks ni dependencias. Todo se calcula en el navegador y no se envía nada. La configuración queda en la URL, así que puedes compartir un cálculo copiando el enlace.

## Cómo calcula

| Recurso | Regla |
|---|---|
| RAM | Suma de cada componente, más el margen que elijas (25 % por defecto), redondeada al tamaño habitual siguiente: 1, 2, 4, 6, 8, 12, 16, 24, 32 GB... |
| vCPU | Suma de cada componente con un 20 % extra, redondeada a 1, 2, 4, 6, 8, 12, 16... |
| Disco | Sistema, imágenes de Docker, historial de n8n en PostgreSQL y un 30 % libre para actualizaciones, logs y copias |
| Tráfico | Datos que entran y salen en cada ejecución de n8n, 3 GB al mes por terminal de MetaTrader y lo que indiques para tus apps |

### Por qué el margen de memoria

Cuando un VPS se queda sin RAM, Linux cierra a la fuerza el proceso que más memoria usa. En un servidor de n8n suele ser n8n o PostgreSQL, y la ejecución en curso se pierde. Los picos llegan cuando un workflow carga un archivo grande o cuando coinciden varias ejecuciones. El margen cubre esos picos y deja sitio a la caché de disco del sistema.

### Supuestos

Todos están al principio de [`calc.js`](calc.js), en el objeto `SUPUESTOS`:

- Los que vienen de documentación pública: n8n borra por defecto las ejecuciones de más de 336 horas (14 días) o por encima de 10 000 guardadas; Coolify pide 2 núcleos, 2 GB de RAM y 10 GB de disco; Windows Server pide 2 GB de RAM (4 GB recomendados con escritorio) y 32 GB de disco como mínimo absoluto.
- El resto son puntos de partida nuestros: memoria por proceso de n8n y por ejecución simultánea según el tipo de workflow, tamaño de un contenedor típico, memoria por terminal de MetaTrader. n8n no publica un mínimo fijo, porque el consumo depende de los datos de cada ejecución.

Cuando tu servidor esté en marcha, mide con `docker stats` y cambia esos valores si tu caso es distinto. Si encuentras una cifra mejor documentada, abre un issue o un pull request.

## Usarla en local

Abre `index.html` en el navegador. No hace falta servidor.

## Tests

```
node --test test/
```

Node 18 o más reciente. Los tests comprueban las fórmulas: redondeos, margen, modo cola, límite de historial de n8n, mínimo de Coolify, Windows frente a Wine, tráfico y entradas inválidas.

## Sobre este proyecto

Lo mantiene el equipo de [NodoVPS](https://nodovps.com/?utm_source=github&utm_campaign=calculadora-vps-n8n), un servicio de VPS KVM con disco NVMe. Si ya sabes qué tamaño necesitas, en la página hay un enlace a los planes. La calculadora no depende de ningún proveedor y vale para elegir servidor en cualquier sitio.

Licencia MIT.
