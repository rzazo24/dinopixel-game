# DinoPixel

*Español · [English](README.en.md)*

**[Juega ahora: dinopixel-game.vercel.app](https://dinopixel-game.vercel.app/)**

Un juego de correr y saltar al estilo del dinosaurio de Chrome, en pixel art a color, con **13 animales
desbloqueables**, cada uno con su propia habilidad. Se juega en el navegador y se puede instalar como **PWA**
(funciona sin conexión). Sin dependencias ni paso de compilación: HTML, CSS y JavaScript puros.

| Menú | Partida |
|---|---|
| ![Menú](docs/menu.png) | ![Partida](docs/game.png) |

## Cómo se juega

| Acción | Teclado | Táctil |
|---|---|---|
| Saltar | `Espacio` / `↑` / `W` | Toca la pantalla |
| Salto más corto | Suelta la tecla pronto | Toque corto |
| Caer rápido (en el aire) | `↓` / `S` | Desliza hacia abajo |
| Pausa | `P` / `Esc` | Botón ⏸ |
| Pantalla completa | `F` | Se activa al pulsar JUGAR |
| Efectos de sonido | `M` | Botón del menú |
| Música | `N` | Botón del menú |

Solo hay una acción: **saltar** (mantén para saltar más alto), y en el aire puedes **caer rápido**. Si pulsas saltar un
instante antes de aterrizar, el salto se guarda y sale al tocar el suelo. Pasar **muy cerca** de un obstáculo sin tocarlo da
**+20 puntos** (*¡Cerca!*), y la pantalla tiembla al romperse un escudo o al chocar. Salta los obstáculos del suelo y los pájaros bajos y medios
(estos, un poco más alto); por debajo de los pájaros altos se pasa sin hacer nada. Cada 700 puntos cambia
entre día y noche, y la velocidad aumenta con la puntuación: rápido al principio y cada vez más despacio. Sin combos, la mitad del aumento
llega hacia los tres minutos y casi el máximo, hacia los siete y medio; con buenos combos, más o menos en la mitad de tiempo. Los puntos de las
fases especiales no aceleran la carrera: al volver, sigues a la velocidad que llevabas.

**Obstáculos que se mueven:** desde 800 puntos, alrededor de 1 de cada 4 obstáculos de suelo se mueve más rápido que
el suelo, así que llega antes: una **planta rodadora** que bota (desierto), una **bola de nieve** (nieve) un
**coche** (ciudad), un **coco** que bota (selva) y una **roca** rodando (volcán). Nunca son más altos que un cactus pequeño, y el juego limita su velocidad para que no alcancen al
obstáculo de delante y formen un combo imposible.

**Ritmo:** desde 600 puntos salen, de vez en cuando, **secuencias** preparadas (escalera de cactus, cactus-pájaro bajo-cactus,
dos pájaros altos y un cactus, tres cactus seguidos) con huecos justos, seguidas de un respiro largo. Cada obstáculo
esquivado sin recibir un golpe suma al **combo** (arriba en el centro): con 10 todo puntúa **x2** y con 25, **x3**; un golpe
lo corta. Desde 500 puntos hay **monedas doradas** (valen 2) en sitios con riesgo: encima de un pájaro bajo o medio, o muy
altas sobre un cactus.

**Misiones y jefes:** cada partida trae **3 misiones** al azar (esquivar pájaros, recoger monedas, un combo, esquivas
por los pelos, monedas doradas, llegar a la segunda zona o superar un jefe) que dan 20–30 monedas; se ven en la pausa y
en la pantalla final. En los últimos 250 puntos de cada zona llega su **jefe**: una oleada de su obstáculo móvil
(*Tormenta de arena*, *Avalancha*, *Hora punta*, *Lluvia de cocos*, *Erupción*, *Noche de fantasmas*). Llegar a la zona
siguiente lo supera y da **+100 puntos**.

**Jefes en persona:** si han pasado al menos 40 segundos de carrera desde el último, en lugar de la oleada sale el propio jefe, a la
derecha, con sus ataques. Antes de cada disparo, una **franja roja** marca por dónde va a pasar: si es baja, salta; si es alta,
quédate en el suelo. Lo que cae del cielo avisa con su sombra.

| Zona | Jefe | Ataques |
| --- | --- | --- |
| Desierto | Rey cactus | espinas bajas y altas, plantas rodadoras |
| Nieve | Yeti | bolas de nieve que crecen al rodar, carámbanos |
| Ciudad | Semáforo loco | coches, autobuses (salto largo) y señales altas; su luz también avisa: rojo, quieto; verde, salta |
| Selva | Gorila | cocos que botan (unos se saltan, otros pasan por encima) y temblores |
| Volcán | Gólem de lava | grietas en el suelo, rocas y llamas |
| Cementerio | Calabaza gigante | fantasmas que casi desaparecen y murciélagos |
| Polo Norte | Cascanueces | regalos que caen, bolas de Navidad y bastones altos |

Tiene 3 ataques (4 desde la segunda vuelta, y más largos desde la tercera), uno por tramo de su barra de vida. En una pausa se le escapa
una **bomba**: si la coges saltando, se la devuelves, pierde su último ataque y suelta 12 monedas en vez de 6. Durante la pelea los
puntos avanzan a su propio ritmo hasta el final de la zona; a cambio, el premio (100, o 200 desde la segunda vuelta) se multiplica
por tu combo. En un duelo, sus ataques son los mismos para los dos.

**Fases especiales:** al superar el jefe de la segunda zona (3000 puntos) se despeja el camino y se abre un **portal**
que te lleva a un minijuego; al acabar sales por él y la carrera sigue donde estaba. Después sale otro tras un jefe, con al menos 2 minutos de carrera entre uno y otro. Hay siete y se **turnan** (el primero, al azar). Duran 40 segundos, completarlos da
**+250 puntos y 25 monedas** y, si te pillan o se acaba el tiempo, la carrera sigue y conservas lo ganado. En un duelo son iguales para los dos.

- **Laberinto**: deslizando el dedo (o con las flechas / WASD) recorres los pasillos comiendo migas (5 puntos) y monedas mientras te persiguen pájaros; una
  estrella los asusta 7 segundos y te deja atraparlos (50 puntos cada uno). Se genera al momento y desde la segunda vuelta hay un pájaro más.
  Los giros se pueden pedir por adelantado, hasta 3 seguidos, y uno pedido justo después de pasar el cruce también vale.
- **Cruce**: 3 tramos de carriles por los que pasa el obstáculo móvil de la zona (coches, bolas de nieve, cocos...). Tocar avanza un paso y deslizar te mueve
  en esa dirección (o flechas / WASD, y espacio para avanzar). Tienes 3 vidas: cada golpe te devuelve a la última franja segura. Cada fila nueva da 10 puntos
  y cada tramo, 50. En cada vuelta el tráfico va más rápido.
- **Fila de pollitos**: deslizando el dedo (o con las flechas / WASD) recoges 20 pollitos (20 puntos cada uno), que te siguen en fila; cuantos más llevas, más
  rápido vas. Si pisas la fila, los pollitos de ahí en adelante se escapan y hay que volver a recogerlos. Puedes pedir hasta tres giros por adelantado, uno
  pedido un pelín tarde aún cuenta y, si pides volver atrás, tu animal da la vuelta solo sin pisar la fila. Desde la segunda vuelta un pájaro rojo cruza el corral
  (un **!** avisa por dónde) y también rompe la fila.
- **Subida**: visto de lado. Tu animal salta solo y tú lo mueves con el dedo a los lados (o con las flechas / A y D) para subir de plataforma en plataforma
  hasta los 70 metros (6 puntos cada uno) mientras sube la lava. Las azules se mueven, las marrones se rompen al pisarlas (y vuelven a salir) y los muelles te
  lanzan más alto. Tienes 3 vidas: la lava te quita una y te lanza hacia arriba. En cada vuelta la lava sube más rápido y las plataformas son más estrechas.
- **Excavación**: un corte del terreno. Deslizando y manteniendo el dedo (o las flechas / WASD) cavas hacia ese lado, y al soltar paras; por un túnel vas más
  rápido que por la tierra. Hay que desenterrar 14 fósiles (25 puntos cada uno). Una roca sin tierra debajo tiembla y cae por el túnel: si te pilla, pierdes una
  de tus 3 vidas. Desde la segunda vuelta un topo cruza cavando (un **!** avisa por dónde) y deja rocas sin apoyo; si le cae una encima, ganas 50 puntos.
- **Lluvia de huevos**: las gallinas de la viga ponen huevos (la que va a poner, tiembla) y tú los coges con la cesta, moviéndote con el dedo a los lados (o con
  las flechas / A y D). Solo cuentan (15 puntos cada uno) al dejarlos en uno de los dos nidos, a los lados; hay que reunir 24. En la cesta caben 8 y los dorados
  valen por 3. Las piedras te quitan una de tus 3 vidas y rompen los huevos que lleves. En cada vuelta todo cae más rápido y hay más piedras.
- **Parejas**: 16 tarjetas con animales, boca abajo. Al empezar las ves todas unos 2 segundos (menos en cada vuelta) y después las levantas de dos en dos,
  tocándolas o con las flechas y espacio. Dos iguales se quedan (50 puntos y una moneda); dos distintas se vuelven a tapar, y si tocas otra no hace falta
  esperar. Son 8 parejas; no hay vidas: solo cuenta el reloj, que se para mientras las ves todas. Desde la segunda vuelta son 9 parejas y, cada dos fallos (cada fallo
  desde la tercera), dos tarjetas se cambian de sitio a la vista.

Para probar uno en concreto: `?stage=maze`, `?stage=cross`, `?stage=chicks`, `?stage=climb`, `?stage=dig`, `?stage=eggs` o `?stage=memo` en la dirección hace que siempre salga ese.

**Monedas y objetos:** las monedas dan 10 puntos y salen en arco sobre algunos cactus (se cogen al saltarlos) o en
fila tras un obstáculo, a ras de suelo o en alto. Desde 400 puntos aparecen, de vez en cuando, un **escudo** (aguanta
un golpe, con cualquier animal; se acumulan) y un **imán** (atrae las monedas cercanas durante 6 s; si coges otro, el tiempo se suma), una **estrella** (+1 al
multiplicador de puntos durante 8 s: x1 pasa a x2, y un combo x3 a x4), un **reloj** (cámara lenta unos segundos: todo va un
35 % más despacio, también tus saltos) y un **cohete** (4 s volando tras una fila de monedas que sube y baja: lo llevas moviendo el dedo
arriba y abajo o con las flechas; nada te hace daño, si bajas te llevas los obstáculos por delante y el aterrizaje está protegido; lo que pasas volando no suma ni rompe el combo). Un contador bajo la
puntuación muestra las monedas de la partida frente a las que han pasado (por ejemplo **12/15**: se te han escapado 3; al acabar se ve también cuántas perdiste), y el **monedero** de la esquina del menú, las monedas que puedes gastar.

**Tienda:** las monedas se gastan en la **Tienda** (botón del menú, o tocando el monedero): desbloquear un animal antes
de llegar a su puntuación (cuesta su puntuación entre 10: gato 100, …, mapache 1200) comprar **colores** (Dorado,
Sombra, Hielo, Chicle; 300 cada uno) o **sombreros** (Gorra 150, Chistera 250, Vaquero 300, Papá Noel 400, Corona 600).
**Accesorios con poderes** (uno por animal): **Botas con muelles** (500, saltas un 15 % más alto),
**Bufanda magnética** (400, el imán dura 10 s y atrae desde más lejos), **Collar de la suerte** (600, salen monedas
tras muchos más obstáculos) y **Gafas de aviador** (700, los pájaros salen más lejos y un **!** rojo en el borde avisa
de que vienen). En el ranking (global y por animal), las puntuaciones hechas con un accesorio llevan su icono junto al animal, un
**\*** y van en naranja, con una leyenda debajo.
**Mejoras** (pestaña *Mejoras*, valen para todas las partidas y todos los animales, 5 niveles cada una a 100, 250, 500,
1000 y 2000 monedas): **Imán duradero** (+1 s de imán por nivel), **Más potenciadores** (potenciadores más a
menudo: del 10 % al 16 % de los obstáculos) y **Fiebre del oro** (monedas doradas más a menudo: del 30 % al 60 %).
Colores, sombreros y accesorios se compran una vez, sirven para todos los animales y se elige cuál lleva cada uno; se ven en la
partida y en el menú. El monedero
muestra el saldo; lo gastado no resta progreso a los logros de monedas.

**Reto del día:** cada día hay un reto distinto (el mismo todo el día, se renueva a medianoche): llegar a X puntos
con un animal, recoger X monedas, esquivar X pájaros u obstáculos, o aguantar X segundos, siempre en una
partida. Da 50–70 monedas, +10 por cada día seguido de racha (hasta +50). Se ve en el botón **Reto** del menú y en la
pantalla de inicio de partida. Las monedas de premio se pueden gastar, pero no cuentan para los logros de monedas.

**Retos semanales:** cada semana (de lunes a domingo) hay 3 retos que suman todas las partidas de la semana:
recoger 250–400 monedas, esquivar 30–50 pájaros o 300–500 obstáculos, superar 3–5 jefes, jugar 15–25 partidas o
completar 6–10 misiones. Dan 300 o 400 monedas cada uno. Se ven, con su barra de progreso, en el botón **Reto** del menú.
Las partidas en modo Zen no cuentan.

**Fantasma del récord:** una silueta blanca y translúcida de tu animal, con el letrero *RÉCORD*, corre por delante
cuando te acercas a tu mejor puntuación con ese animal. Cuando la adelantas aparece *¡Nuevo récord!*. No sale en la
primera partida ni en modo Zen.

**Duelos por enlace:** al terminar una partida, **Retar a un amigo** manda un enlace con tu puntuación, tu animal, el modo
y tu apodo. Quien lo abre ve el reto en el menú y, con el animal que quiera, corre el **mismo recorrido** (la misma
secuencia de obstáculos), con la silueta de tu animal corriendo donde acabó tu partida. Si te adelanta, gana el duelo (logro
*Duelista*) y puede devolverte el reto. Se puede intentar las veces que haga falta. Los duelos dan monedas y cuentan para
los récords propios, pero no entran en el ranking, porque el recorrido se puede practicar.

**Estadísticas:** pestaña dentro de **Logros** con partidas, tiempo jugado, mejor puntuación, saltos, esquivas,
monedas recogidas y gastadas, y el récord de cada animal.

**Zonas:** cada 1500 puntos cambias de escenario, con transición de colores y aviso: **Desierto** (cactus),
**Nieve** (muñecos de nieve y pinos) y **Ciudad** (conos y bocas de incendio, con edificios al fondo), **Selva** (arbustos y tocones) y **Volcán**
(rocas y rocas de lava). Después empieza otra **vuelta**.
Los obstáculos fijos de cada zona tienen el mismo tamaño, así que cambia el paisaje, no la dificultad.
Cada zona tiene su propio paisaje de fondo en varias capas que se mueven a distinta velocidad: mesetas y saguaros, montañas nevadas con
cabañas, rascacielos que encienden las ventanas de noche, selva con luciérnagas, volcanes que humean, colinas con cruces y una
capilla (Halloween) o auroras boreales (Navidad). Los fondos van en tonos suaves y sin borde negro, para que los obstáculos destaquen.

**Vueltas:** al pasar la última zona (7500 puntos; 9000 en Halloween y Navidad, que tienen seis zonas) empieza otra vuelta, cada una con su
clima: la 2 trae **viento** (unas rachas con las que flotas más al saltar), la 3 **niebla** (los obstáculos se ven más tarde), la 4
**tormenta** (lluvia, relámpagos suaves y más obstáculos que se mueven), y la 5 y la 6 los combinan; después se repiten. Cada
vuelta da de 50 a 150 monedas. Desde la segunda, los **jefes** duran más (350 puntos), traen pájaros y dan **+200 puntos**. Con
la opción de reducir movimiento del dispositivo no hay relámpagos.

Desde la segunda vuelta las zonas salen **en otro orden** (sorteado con la semilla de la partida, así que en un duelo es el mismo) y con
**otra luz**: atardecer, verde mar, violeta y rosa. Y aparecen obstáculos nuevos, que ocupan el sitio de parte de los fijos:

- **Agujeros** (vuelta 2): no hay suelo, hay que saltarlos. Los del volcán tienen lava.
- **Pájaros rojos** (vuelta 3): vienen altos, pero bajan en picado antes de llegar: se saltan.
- **Rocas que caen** (vuelta 4): su sombra, con dos marcas que parpadean, dice dónde caerán; después se saltan como las demás.

**Eventos sorpresa** (desde la vuelta 2, como mucho uno por zona y con al menos 45 s de carrera entre dos): se anuncian con el camino despejado, duran
de 8 a 10 s, nunca coinciden con un jefe y superarlos da **+100 puntos**.

- **Lluvia de monedas**: sin obstáculos; las doradas (valen 2) se quedan a la altura de un salto.
- **Gravedad baja**: saltas mucho más alto y caes despacio; los obstáculos vienen más separados.
- **Bandada**: solo pájaros, altos, medios y bajos.
- **Apagón**: solo ves lo que tienes cerca.

**Ventajas**: al completar cada vuelta la carrera se detiene y eliges **1 de 3 ventajas**, que duran toda la partida (como mucho una elección por minuto de
carrera). Se elige tocando, con las teclas 1, 2 y 3 o con las flechas e Intro; el primer medio segundo largo no cuenta, para que un toque de salto no elija por ti.
Las que tienes se ven abajo a la derecha y en la pausa. En un duelo, los dos reciben la misma oferta. En zen, si empiezas en una vuelta avanzada eliges una al salir.

| Ventaja | Qué hace |
|---|---|
| Escudos | Uno al elegirla y otro cada 40 s, hasta 3 (no sale en zen) |
| Monedas dobles | Cada moneda vale por dos |
| Imán fijo | Atrae siempre las monedas cercanas |
| Combo rápido | x2 con 6 esquivados y x3 con 15 |
| Más poder | Salen el doble de potenciadores |
| Doble salto | Otro salto en el aire (al gato no le sale: ya lo tiene) |
| Más tiempo | Los potenciadores duran un 50% más |
| Segunda vida | Te salva una vez de perder; luego puede volver a salir (no sale en zen) |
| Temerario | Pasar muy cerca da 40 puntos en vez de 20 |

## Halloween (del 24 de octubre al 2 de noviembre)

Durante esos días el juego se disfraza solo, sin tocar nada:

- **Ambiente:** los pájaros son **murciélagos**, las monedas son **caramelos**, salen **calabazas** entre los cactus,
  la noche llega antes (a los 350 puntos) y es morada, con luna llena naranja. El menú se tiñe de morado y naranja,
  con murciélagos, calabazas y un *¡Feliz Halloween!*.
- **Zona Cementerio:** sexta zona después del volcán, con lápidas y calabazas, un **fantasma** flotante como obstáculo
  que se mueve y su propia canción tétrica.
- **Tienda de temporada:** sombreros **Bruja** (250) y **Calabaza** (350), y colores **Zombi** y **Fantasma** (300).
  Solo se venden esos días, pero lo que compres se queda para siempre.
- **Reto especial el 31:** *Truco o trato*, recoge 31 caramelos en una partida (100 monedas).
- **Logro *Truco o trato*:** recoge 100 caramelos en Halloween.

Para probarlo fuera de fecha: `?season=halloween` en la URL (y `?season=off` para quitarlo).

## Navidad (del 15 de diciembre al 6 de enero; en 2026, desde el 8 de noviembre)

- **Ambiente:** **nieva** en todas las zonas, las monedas son **regalos** y salen **árboles de Navidad** entre los
  obstáculos. El menú se viste de verde y rojo, con nieve cayendo, dos árboles y un *¡Feliz Navidad!*.
- **Zona Polo Norte:** sexta zona después del volcán, con regalos gigantes y árboles de Navidad, un **trineo
  desbocado** como obstáculo móvil, su jefe (*Trineo desbocado* o el *Cascanueces* en persona) y su propia canción navideña.
- **Tienda de temporada:** gorros **Reno** y **Gorro de elfo** (300), y colores **Elfo** y **Jengibre** (300).
  Solo se venden esos días, pero lo que compres se queda para siempre.
- **Reto especial el 25:** recoge 25 regalos en una partida (100 monedas).
- **Logro *Feliz Navidad*:** recoge 100 regalos en Navidad.
- **Nochevieja y Año Nuevo (31 de diciembre y 1 de enero):** es de noche toda la partida, con **fuegos artificiales**
  en el cielo (no salen si el dispositivo pide menos movimiento), las monedas son **uvas** y el menú felicita el año.
  Reto especial del 31: tomar las **12 uvas** en una partida (120 monedas).
- **Reyes (5 y 6 de enero):** la **estrella** guía a los tres Reyes en camello por las colinas. Reto especial del 6: recoger
  30 regalos en una partida (100 monedas).

Para probarlo fuera de fecha: `?season=christmas`, `?season=newyear` o `?season=kings`. Si la app se queda abierta de un
día para otro, al volver al menú se recarga sola cuando cambia la temporada.

## Modos

Botón **Modo** del menú (se recuerda en cada dispositivo):

- **Normal**: el juego de siempre.
- **Difícil**: empieza más rápido (7,5 en vez de 6), llega a una velocidad máxima mayor (15 en vez de 13) y el doble de pronto, y salen muchos
  más pájaros, desde los 150 puntos. Cuenta para todo, y en el ranking la puntuación lleva la marca **DIF**.
- **Zen**: no puedes perder (un golpe solo parpadea y corta el combo) y, con el botón **Empezar**, puedes salir en
  cualquier zona o vuelta que ya hayas alcanzado. No cuenta para nada: ni récords, ni ranking, ni monedas, ni logros, ni
  misiones. Sirve para practicar.

## Animales y habilidades

Empiezas con el dino; el resto se desbloquea con tu **mejor puntuación** (con cualquier animal): uno nuevo cada 1000 puntos.

| Animal | Puntos | Habilidad |
|---|---|---|
| Dino | 0 | Clásico, sin habilidad |
| Gato | 1000 | **Salto doble**: un segundo salto en el aire |
| Perro | 2000 | **Escudo**: empieza cada partida con un escudo (se suma a los que recoja); solo ese cuenta para el logro *Escudo de hierro* |
| Conejo | 3000 | **Salto alto** |
| Gallina | 4000 | **Planeo**: mantén pulsado al caer |
| Pingüino | 5000 | **Patinador**: suma un 50 % más de puntos |
| Rana | 6000 | **Supersalto**: se carga sola mientras corre por el suelo; tras ~¾ s sin saltar, el siguiente salto es mucho más alto (una barra amarilla encima avisa) |
| Zorro | 7000 | **Esquiva**: el primer pájaro que le toca lo atraviesa; luego se recarga en 8 s (barra naranja = lista) |
| Tortuga | 8000 | **Caparazón**: los pájaros no le hacen daño |
| Erizo | 9000 | **Bola**: en el aire, al deslizar hacia abajo (o pulsar abajo) cae hecho una bola y rompe el obstáculo que aplaste: +30 puntos (por el combo), cuenta como esquivado y rebota, así que puede encadenar otro. Al caer rueda un instante. Si no rompe nada, tarda algo más de 1 s en poder repetirla (barra blanca). Los agujeros y los temblores no se rompen |
| Canguro | 10 000 | **Rebote**: si saltas justo al tocar el suelo (un instante antes o después), cada salto seguido llega más alto, hasta el tercero (tres cuadritos encima lo indican). A la altura máxima, cada rebote da +20 puntos (por el combo). Soltar antes acorta el salto, como siempre |
| Rino | 11 000 | **Embestida**: derriba el primer obstáculo del suelo que toque, sin perder el combo; luego se recarga en 20 s (barra naranja = lista). No sirve con pájaros, agujeros ni temblores |
| Mapache | 12 000 | **Manos largas**: atrae siempre las monedas cercanas y una de cada 5 vale doble (en la carrera; no en las fases especiales) |

Los récords se guardan por animal en el navegador (`localStorage`).

## Logros

44 logros con aviso en pantalla al conseguirlos y una pantalla **Logros** (botón del menú) con el progreso de cada
uno. Entre ellos: puntuaciones (500 a 7000), partidas jugadas, saltos, obstáculos y pájaros esquivados, monedas (100 y 1000), aguantar 2 minutos, uno por habilidad (doble salto del gato, escudo del perro, planeo de la gallina, deslizar del
pingüino, bola del erizo, rebote del canguro, embestida del rino, monedas dobles del mapache), 1500 con cada animal, desbloquear los 13, entrar en el top 3 del ranking, ser el número 1 de la semana, completar 7 retos diarios, un combo de 50, completar una vuelta a todas las zonas, usar los 5 potenciadores, completar un laberinto, un cruce, una fila de pollitos, una subida, una excavación, una lluvia de huevos y una fase de parejas, superar los 4 eventos sorpresa, elegir 5 ventajas distintas, superar a 5 jefes distintos en persona, compartir, ganar un duelo, recoger 100 caramelos en Halloween y 100 regalos en Navidad. Se guardan en el
navegador (`localStorage`); los que ya cumplas al abrir el juego se marcan solos, sin avisos.

## Ajustes

Velocidad, efectos, música, volumen, vibración, idioma y **Consejos** están juntos en el botón **Ajustes** del menú.
**Consejos** (tutorial): la primera vez que aparece cada cosa (saltar, caer rápido, pájaros, monedas, monedas doradas,
escudo, imán, estrella, reloj, cohete, obstáculos que se mueven, combo, esquivas por los pelos, jefes, misiones) sale un consejo corto en la
partida, una sola vez. Se pueden quitar; al volver a activarlos, el tutorial empieza de nuevo.

- **Pausa**: Seguir, velocidad, volumen, pantalla completa, ranking, logros, ayuda y volver al menú.
- **Velocidad** (60–100 %): ralentiza todo el juego por igual. Por defecto 100 % en móvil y 80 % en PC.
- **Volumen** (botón del menú y de la pausa): 25, 50, 75 o 100 %, para música y efectos a la vez, con un pitido para
  oír el nivel. Se recuerda.
- **Efectos** (`M`): sonidos generados con WebAudio (no hay archivos de audio). Un tic suave cada 500 puntos (con un
  parpadeo del marcador), un arpegio al conseguir un logro y una fanfarria al desbloquear un animal.
- **Música** (`N`): chiptune generado en directo, sin archivos de audio, así que funciona sin conexión. Cada zona tiene su canción,
  con versión de día y de noche: el desierto en tono mayor (menor de noche), la nieve tranquila y con melodía de
  campanita, y la ciudad más rápida, con bajo en corcheas y bombo en cada tiempo; la selva
  alegre, con melodía de marimba, y el volcán grave y oscuro, el más rápido. El tempo sube con la velocidad del juego (y con el ajuste de
  velocidad), y al ir más rápido entran el charles y el bombo. Se pausa con la pausa y se corta al morir; el menú
  es silencioso. Los efectos y la música se activan por separado y se recuerdan.
- **Vibración**: solo en Android (en iPhone no aparece el botón: Safari no permite vibrar desde una web).
- **Idioma**: español o inglés. Se elige solo según el idioma del navegador y se cambia con el botón *English* / *Español* del menú.
- **Ranking**: botón *Ranking* del menú y de la pausa (ver más abajo), con opción de borrar tus datos.
- **Ayuda**: botón *Ayuda* del menú y de la pausa (o la tecla `H`), con controles, animales y consejos.

## Guardado en el servidor

Botón **Guardado** (nube) en el menú. Al activarlo, el servidor da un **código de recuperación** (`XXXXX-XXXXX`):
con él recuperas tu partida en otro móvil o después de borrar los datos del navegador. Sin cuentas ni contraseñas.

- **Qué se guarda:** récords, monedas, compras, colores, logros, estadísticas, la racha del reto diario, el apodo y
  tu identidad en el ranking. No se guardan los ajustes del dispositivo (velocidad, volumen, música, efectos, vibración, idioma).
- **Cuándo:** solo, al terminar cada partida, al comprar en la tienda, al cambiar de apodo y al cerrar la app; y con
  *Guardar ahora*.
- **Recuperar** sustituye el progreso del dispositivo (con doble confirmación). Si juegas en dos móviles a la vez con
  el mismo código, vale la última partida guardada.
- **Privacidad y seguridad:** el servidor no guarda el código, solo una huella (hash) de él; la carga está limitada a 20
  intentos por hora e IP para que los códigos no se puedan adivinar; *Borrar copia del servidor* la elimina, y si no
  se usa caduca a los ~13 meses.

Endpoints: `POST /api/save` (`{ data }` crea, `{ code, data }` actualiza, `{ code, delete: true }` borra) y
`POST /api/load` (`{ code }`).

## Ranking global

Ranking online con **apodo**, en dos periodos: **Semana** (se reinicia sola cada lunes a las 00:00 UTC, con cuenta atrás) e **Histórico**. Cada uno tiene tablero global y uno por animal (top 20 y tu posición), y cada fila muestra el icono del animal con el que se logró la puntuación. Se abre desde el botón
*Ranking* del menú o de la pausa; al morir, el juego muestra tu puesto.

- **Cómo funciona:** funciones de Vercel en [api/](api/) (sin dependencias) guardan las puntuaciones en
  [Upstash Redis](https://upstash.com/) usando su API REST. Solo se guarda tu apodo (siempre en mayúsculas), un id aleatorio y tu mejor
  puntuación (la IP se usa un momento para limitar envíos y no se almacena).
- **Sin conexión:** la puntuación se guarda y se envía cuando vuelva la red. Si el ranking no está configurado,
  el juego funciona igual y la pantalla de ranking avisa de que no está disponible.
- **Trampas:** no hay protección perfecta en un juego de navegador. El servidor firma cada partida al empezar,
  comprueba que el tiempo transcurrido cuadre con la puntuación, acepta cada partida una sola vez, limita los
  envíos por jugador e IP y filtra apodos. Frena las trampas casuales, no a alguien decidido.

**Activarlo en Vercel** (una sola vez):

1. En el proyecto de Vercel: *Storage → Create Database → Upstash (Redis)*. El plan **Free** basta de sobra.
2. Conéctalo al proyecto. Vercel crea las variables `KV_REST_API_URL` y `KV_REST_API_TOKEN`
   (también valen `UPSTASH_REDIS_REST_URL` y `UPSTASH_REDIS_REST_TOKEN`).
3. Vuelve a desplegar. Opcional: define `SCORE_SECRET` para firmar las partidas con tu propia clave.

Endpoints: `GET /api/start`, `POST /api/score`, `GET /api/ranking?board=all|dino|cat|dog|bunny|chick|peng`,
`POST /api/name`, `POST /api/delete`. `ranking` acepta `period=week|all`.

Upstash archiva las bases gratuitas que pasan un tiempo sin uso: un *cron* diario de Vercel ([vercel.json](vercel.json))
llama a `GET /api/ping`, que deja anotada la hora para mantenerla activa. Al abrir
`/api/ping`, `lastCron` dice cuándo se ejecutó por última vez (`null` = nunca).

**Privacidad:** solo se guardan tu apodo (en mayúsculas), tu mejor puntuación y un id aleatorio generado en tu
dispositivo. El botón *Borrar mis datos* de la pantalla de ranking (con doble confirmación) elimina tu apodo y tus
puntuaciones de todos los tableros y genera un id nuevo. La consulta del ranking está limitada por IP para acotar el
gasto.

## Tests

Sin dependencias: Node 22+ y Chrome/Chromium.

```bash
node tests/run.mjs        # sintaxis + tests de la API + tests del juego en Chrome (~1 min)
node tests/api.test.mjs   # solo la API (validaciones, anti-trampas, ranking semanal, borrado, límites)
node tests/ui.test.mjs    # solo el juego (menú, partida, habilidades, logros, ranking, PWA)
```

Los tests arrancan un Redis simulado y un servidor local que ejecuta `api/*.js` como Vercel, y manejan Chrome por
DevTools. El juego expone `window.__dp` solo si la URL lleva `?test=1`. Si Chrome no está en el `PATH`, define
`CHROME_BIN`. GitHub Actions ([.github/workflows/test.yml](.github/workflows/test.yml)) los ejecuta en cada subida.

## Compartir

Al morir aparece el botón **Retar a un amigo** (en modo Zen, **Compartir**, sin duelo): abre el menú de compartir del móvil (o copia el texto y el enlace al
portapapeles en escritorio). El enlace al juego muestra una vista previa con imagen en WhatsApp, Telegram y redes
(`og-image.png`, generada a partir del propio juego).

El duelo va entero en el enlace, sin guardar nada en el servidor: `/?duel=<semilla>.<puntos>.<animal>.<n|h>.<apodo>`
(`h` = modo difícil; el apodo es opcional). Cada obstáculo se sortea solo con la semilla y su número de orden, así que el
recorrido coincide aunque las puntuaciones se separen; lo que depende de los puntos (zona, pájaros, jefes) puede variar.

## Ejecutarlo en local

```bash
python3 -m http.server 8080
# abre http://localhost:8080
```

Hace falta servirlo por `http://localhost` (o HTTPS): el service worker no funciona abriendo el archivo con `file://`.
Con este servidor el ranking aparece como no disponible; para probarlo en local hace falta `vercel dev` con las
variables de Upstash.

## Desplegar en Vercel

Es un sitio estático: en Vercel elige el preset **Other**, sin *Build Command* ni *Output Directory*.
[vercel.json](vercel.json) ya fija las cabeceras de caché de `sw.js` y del manifest.
El proyecto incluye **Vercel Analytics**; actívalo en la pestaña *Analytics* del proyecto.

## PWA: publicar una versión nueva

El service worker guarda los archivos en una caché con nombre. Para que los usuarios reciban un cambio y vean el
aviso **"Nueva versión"**, sube el número de `CACHE` en [sw.js](sw.js) en cada publicación:

```js
const CACHE = 'dinopixel-v113';   // -> 'dinopixel-v114', ...
```

Notas de instalación:

- **Android (Chrome):** menú ⋮ → *Instalar aplicación*. Se abre en horizontal y a pantalla completa, sin barra de estado ni botones del sistema. Si ya la tenías instalada, Chrome actualiza la app solo en un día o así; para verlo ya, desinstálala y vuelve a instalarla.
- **iPhone/iPad:** Safari → Compartir → *Añadir a pantalla de inicio*. iOS no permite fijar la orientación ni
  vibrar; si el móvil está en vertical, el juego pide girarlo.
- Si ya habías instalado una versión antigua como acceso directo, bórrala y vuelve a instalarla.

## Estructura

```
index.html      menú, escenario del juego, overlays y etiquetas de vista previa (Open Graph)
style.css       interfaz pixel (botones biselados, iconos, adaptación a móvil/notch)
js/             el juego, dividido por temas y cargado en este orden:
  i18n.js         idioma (español/inglés) y traducción de la página
  sprites.js      constantes, sprites de animales y obstáculos
  helpers.js      utilidades, paletas de día/noche y zonas
  canvas.js       canvas a resolución nativa y márgenes del notch
  audio.js        efectos, música chiptune y vibración
  progress.js     desbloqueos, logros y habilidades
  duel.js         duelos por enlace y recorridos con semilla
  engine.js       estado, obstáculos, física y colisiones
  scenery.js      cielo, paisaje de cada zona y suelo
  render.js       dibujo del juego y fuente pixel
  maze.js         fases especiales: lo común y el laberinto
  cross.js        fase especial: el cruce
  chicks.js       fase especial: la fila de pollitos
  climb.js        fase especial: la subida
  dig.js          fase especial: la excavación
  eggs.js         fase especial: la lluvia de huevos
  memo.js         fase especial: las parejas
  portal.js       el portal y el iris con los que se entra y se sale de ellas
  events.js       eventos sorpresa de las vueltas
  boss.js         jefes de zona en persona
  perks.js        ventajas que se eligen al completar una vuelta
  controls.js     iconos, volumen, velocidad, bucle, pausa y entrada
  screens.js      ayuda, compartir y logros
  ranking.js      ranking online
  daily.js        reto del día
  cloud.js        guardado en el servidor (código de recuperación)
  menu.js         menú, ajustes, instalación, PWA y gancho de tests
sw.js           service worker (caché, aviso de nueva versión)
api/            funciones del ranking (Vercel Functions + Upstash Redis)
tests/          tests automáticos (API y navegador)
manifest.json   datos de la PWA
icons/          iconos de la app
fonts/          Press Start 2P (licencia OFL)
docs/           capturas del README y del manifest
og-image.png    imagen de vista previa al compartir el enlace (1200x630)
```

Cómo está hecho, por si quieres tocarlo:

- **Sprites** definidos como texto en [js/sprites.js](js/sprites.js) (`ANIMALS`), con contorno automático. Para añadir un animal, copia una entrada y define su cuerpo, patas y habilidad.
- **Resolución nativa**: el canvas usa los píxeles reales de la pantalla con escala entera, así que el pixel art
  se ve nítido en cualquier densidad.
- **Texto e iconos pixel** dibujados desde mapas de bits, sin imágenes.

## Licencia

El código y el arte de este proyecto se publican bajo la licencia [MIT](LICENSE). La fuente Press Start 2P
(en `fonts/`) mantiene su propia licencia, la [SIL OFL 1.1](fonts/OFL.txt).

## Créditos

- Fuente [Press Start 2P](https://fonts.google.com/specimen/Press+Start+2P) de CodeMan38, bajo licencia
  [SIL Open Font License 1.1](fonts/OFL.txt).
- Inspirado en el dinosaurio sin conexión de Chrome. Todo el arte y el código de este proyecto son originales.
