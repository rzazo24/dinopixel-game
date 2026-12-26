// DinoPixel - pantallas de ayuda, compartir y logros.
// Classic script: shares the page's global scope with the other js/ files, loaded in order by index.html.
'use strict';

/* ---------- help screen ---------- */
const help = $('help'), helpBody = $('help-body');
const bullet = '<i data-icon="play" class="bullet"></i>';
function spriteCanvas(img, cell) {
  const c = document.createElement('canvas');
  c.width = img.width * cell; c.height = img.height * cell;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(img, 0, 0, c.width, c.height);
  return c;
}
const HELP = {
  controls() {
    const keys = (...k) => k.map((x) => '<b>' + x + '</b>').join(' ');
    return `
      <table class="keys">
        <tr><th></th><th>${L('Teclado', 'Keyboard')}</th><th>${L('Táctil', 'Touch')}</th></tr>
        <tr><td>${L('Saltar', 'Jump')}</td><td>${keys(L('ESPACIO', 'SPACE'), '<i data-icon="up"></i>', 'W')}</td><td>${L('Toca', 'Tap')}</td></tr>
        <tr><td>${L('Caer rápido', 'Fast fall')}</td><td>${keys('<i data-icon="down"></i>', 'S')}</td><td>${L('Desliza abajo', 'Swipe down')}</td></tr>
        <tr><td>${L('Pausa', 'Pause')}</td><td>${keys('P', 'ESC')}</td><td>${L('Botón arriba', 'Top button')}</td></tr>
        <tr><td>${L('Pantalla completa', 'Fullscreen')}</td><td>${keys('F')}</td><td></td></tr>
        <tr><td>${L('Efectos', 'Sounds')}</td><td>${keys('M')}</td><td>${L('Botón del menú', 'Menu button')}</td></tr>
        <tr><td>${L('Música', 'Music')}</td><td>${keys('N')}</td><td>${L('Botón del menú', 'Menu button')}</td></tr>
        <tr><td>${L('Ajustes', 'Settings')}</td><td></td><td>${L('Botón del menú', 'Menu button')}</td></tr>
        <tr><td>${L('Ayuda', 'Help')}</td><td>${keys('H')}</td><td>${L('Botón del menú', 'Menu button')}</td></tr>
      </table>
      <p class="note">${L('Mantén pulsado para saltar más alto; suelta pronto para un salto corto. Si pulsas un instante antes de aterrizar, el salto también vale.', 'Hold to jump higher; let go early for a short hop. Pressing a moment before landing still counts.')}</p>
      <h3>${L('Obstáculos', 'Obstacles')}</h3>
      <div class="obs"><span data-sprite="cactus"></span><p>${L('<em>Cactus:</em> salta por encima.', '<em>Cactus:</em> jump over it.')}</p></div>
      <div class="obs"><span data-sprite="bird"></span><p>${L(`<em>Pájaro alto:</em> pasa por debajo sin hacer nada.<br>
        <em>Pájaro medio:</em> salta (un poco más alto).<br><em>Pájaro bajo:</em> salta.`, `<em>High bird:</em> just run under it.<br>
        <em>Middle bird:</em> jump (a bit higher).<br><em>Low bird:</em> jump.`)}</p></div>`;
  },
  animals() {
    return '<div class="ani">' + ANIMALS.map((a) => {
      const open = unlocked(a);
      const [n, d] = ABILITY[a.id];
      return `<div class="row${open ? '' : ' locked'}" data-animal="${a.id}">
        <span class="face"></span>
        <p><em>${a.name}</em> - ${n}<br>${d}<br>
        <span class="req">${a.unlock ? (open ? L('Desbloqueado', 'Unlocked') : '<i data-icon="lock"></i> ' + L('Con ' + a.unlock + ' puntos', 'At ' + a.unlock + ' points')) : L('Desde el principio', 'From the start')}</span></p>
      </div>`;
    }).join('') + '</div>';
  },
  tips() {
    const t = L([
      'Tu <em>mejor puntuación</em> con cualquier animal desbloquea a los demás: uno nuevo cada 1000 puntos.',
      'Cada <em>700 puntos</em> cambia entre día y noche, y el juego va cada vez más rápido.',
      'Los <em>pájaros</em> aparecen a partir de 300 puntos.',
      'Las <em>monedas</em> dan 10 puntos y se gastan en la <em>tienda</em>: animales, colores, sombreros y <em>accesorios con poderes</em> (botas que saltan más, bufanda que alarga el imán, collar con más monedas y gafas que avisan de los pájaros), y <em>mejoras</em> por niveles para todas las partidas (imán más largo, más potenciadores, más monedas doradas).',
      '<em>Potenciadores</em> (desde 400 puntos): cada <em>escudo</em> aguanta un golpe (se acumulan) y el <em>imán</em> atrae monedas 6 segundos (si coges otro, se suman). La <em>estrella</em> suma 1 al multiplicador de puntos durante 8 segundos, el <em>reloj</em> lo pone todo a <em>cámara lenta</em> y el <em>cohete</em> te lleva 4 segundos volando: <em>mueve el dedo</em> arriba y abajo (o usa las flechas) para seguir las monedas; nada te hace daño y, si bajas, te llevas los obstáculos por delante.',
      'Cada <em>1500 puntos</em> cambias de zona: desierto, nieve, ciudad, selva y volcán, cada una con sus obstáculos.',
      'Desde 800 puntos hay <em>obstáculos que se mueven</em> (planta rodadora, bola de nieve, coche, coco, roca): llegan antes, salta un poco antes.',
      'Pasar <em>muy cerca</em> de un obstáculo sin tocarlo da <em>+20 puntos</em> ("¡Cerca!").',
      '<em>Combo:</em> esquiva obstáculos seguidos sin recibir un golpe; con 10 todo puntúa <em>x2</em> y con 25, <em>x3</em>.',
      'Las <em>monedas doradas</em> valen 2, pero están en sitios con riesgo: justo encima de un pájaro o muy altas sobre un cactus.',
      'Cada partida trae <em>3 misiones</em> (míralas en la pausa) que dan monedas al cumplirlas.',
      'Cada semana hay <em>3 retos semanales</em> (botón <em>Reto</em> del menú) que suman todas tus partidas de la semana y dan 300–400 monedas.',
      'Un <em>fantasma</em> de tu animal corre donde acaba tu récord: si lo adelantas, ¡nuevo récord!',
      'Al terminar una partida, <em>Retar a un amigo</em> manda un enlace con tu puntuación: tu amigo corre el <em>mismo recorrido</em> con tu silueta marcando dónde acabaste. Los duelos no entran en el ranking.',
      'Al final de cada zona llega un <em>jefe</em>: una oleada de su obstáculo móvil (tormenta de arena, avalancha, hora punta...). Llega a la zona siguiente para superarlo: <em>+100 puntos</em>.',
      '<em>Jefes en persona:</em> cada 40 segundos de carrera o más, el jefe sale él mismo, con sus propios ataques. Una <em>franja roja</em> avisa por dónde: si es baja, salta; si es alta, quédate en el suelo. Coge la <em>bomba</em> que se le escapa y se la devuelves: pierde un ataque y suelta el doble de monedas. Su premio se <em>multiplica por tu combo</em>.',
      '<em>Fase especial:</em> al superar el jefe de la segunda zona (3000 puntos) se abre un <em>portal</em> que te lleva a un minijuego, y después otro cada 2 minutos de carrera o más, siempre tras un jefe. Se turnan siete, de 40 segundos: si te pillan, la carrera sigue y conservas lo ganado.',
      '<em>Laberinto:</em> desliza (o usa las flechas) para comértelo todo sin que te pillen los pájaros; con una <em>estrella</em> puedes atraparlos tú. Puedes pedir varios giros seguidos por adelantado.',
      '<em>Cruce:</em> toca para avanzar y desliza para ir a los lados (o usa las flechas). Cruza 3 tramos de carriles con 3 vidas: cada golpe te devuelve a la última franja segura.',
      '<em>Fila de pollitos:</em> desliza (o usa las flechas) para recoger 20 pollitos, que te siguen en fila. Si pisas la fila, se escapan los de ahí en adelante. Para volver atrás basta un gesto: tu animal <em>da la vuelta solo</em> sin pisarla. Desde la vuelta 2, un pájaro cruza el corral y también la rompe.',
      '<em>Subida:</em> tu animal salta solo: mueve el dedo a los lados (o usa las flechas) para subir de plataforma en plataforma hasta los 70 metros antes que la <em>lava</em>. Tienes 3 vidas. Las marrones se rompen al pisarlas y los <em>muelles</em> te lanzan más alto.',
      '<em>Excavación:</em> desliza y mantén el dedo (o las flechas) para cavar, y suelta para parar. Desentierra 14 fósiles con 3 vidas. Si cavas debajo de una <em>roca</em>, tiembla y cae: apártate. Desde la vuelta 2 cruza un <em>topo</em>: evítalo, o haz que le caiga una roca (+50).',
      '<em>Lluvia de huevos:</em> mueve el dedo a los lados (o usa las flechas) para cogerlos con la cesta, y llévalos a los <em>nidos</em> de los lados: solo cuentan ahí. Reúne 24. Caben 8 en la cesta y los dorados valen 3. Una <em>piedra</em> te quita una de tus 3 vidas y rompe los que lleves.',
      '<em>Parejas:</em> tarjetas con animales, boca abajo. Al empezar las ves todas un momento; después, levántalas de dos en dos (tócalas, o flechas y espacio): si son iguales, te las quedas. Encuentra todas antes de que se acabe el tiempo: fallar no quita vidas, solo segundos. Son 8 parejas, y 9 desde la vuelta 2: ahí, además, al fallar hay tarjetas que <em>se cambian de sitio</em>.',
      'Tras la última zona empieza otra <em>vuelta</em>, cada una con su clima: <em>viento</em> (con las rachas flotas más al saltar), <em>niebla</em> (los obstáculos se ven más tarde), <em>tormenta</em> (más obstáculos que se mueven) y después combinados. Las zonas salen en <em>otro orden</em> y con otra luz, y hay obstáculos nuevos: <em>agujeros</em> (vuelta 2), <em>pájaros rojos</em> que bajan en picado (vuelta 3) y <em>rocas que caen</em> donde marca su sombra (vuelta 4). Cada vuelta da de 50 a 150 monedas, y sus jefes son más largos, traen pájaros y dan <em>+200 puntos</em>.',
      '<em>Eventos sorpresa</em> (desde la vuelta 2): <em>lluvia de monedas</em>, <em>gravedad baja</em>, <em>bandada</em> de pájaros o <em>apagón</em>. Duran unos segundos y superarlos da <em>+100 puntos</em>.',
      '<em>Ventajas:</em> al completar una vuelta eliges <em>1 de 3</em> y dura toda la partida: escudos, monedas dobles, doble salto, segunda vida... Las que tienes se ven abajo a la derecha y en la pausa.',
      'Botón <em>Modo</em> del menú: <em>Difícil</em> (más rápido y más pájaros; en el ranking sale con la marca DIF) o <em>Zen</em> (no puedes perder y puedes empezar en una zona o vuelta que ya hayas alcanzado; no cuenta para nada: ideal para practicar).',
      'Cada animal guarda su <em>propio récord</em>.',
      'Si el juego te va muy rápido, baja la <em>velocidad</em> en el menú o en la pausa.',
      '<em>Gato:</em> guarda el segundo salto para corregir un salto corto.',
      '<em>Pingüino:</em> cada punto le vale un 50% más: ideal para subir en el ranking.',
      '<em>Gallina:</em> mantén pulsado al caer para planear sobre grupos de cactus.',
    ], [
      'Your <em>best score</em> with any animal unlocks the others: a new one every 1000 points.',
      'Every <em>700 points</em> day turns to night and back, and the game keeps getting faster.',
      '<em>Birds</em> show up from 300 points.',
      '<em>Coins</em> give 10 points and are spent in the <em>shop</em>: animals, colors, hats and <em>gear with powers</em> (boots that jump higher, a scarf that boosts the magnet, a collar with more coins and goggles that warn of birds), and level-by-level <em>upgrades</em> for every run (longer magnet, more power-ups, more gold coins).',
      '<em>Power-ups</em> (from 400 points): each <em>shield</em> takes one hit (they stack) and the <em>magnet</em> pulls coins in for 6 seconds (another one adds 6 more). The <em>star</em> adds 1 to your score multiplier for 8 seconds, the <em>clock</em> puts everything in <em>slow motion</em>, and the <em>rocket</em> takes you flying for 4 seconds: <em>move your finger</em> up and down (or use the arrow keys) to follow the coins; nothing hurts you, and down low you knock the obstacles away.',
      'Every <em>1500 points</em> you change zone: desert, snow, city, jungle and volcano, each with its own obstacles.',
      'From 800 points there are <em>moving obstacles</em> (tumbleweed, snowball, car, coconut, boulder): they arrive sooner, so jump a little earlier.',
      'Passing <em>very close</em> to an obstacle without touching it gives <em>+20 points</em> ("Close!").',
      '<em>Combo:</em> dodge obstacles in a row without a hit; at 10 everything scores <em>x2</em>, and at 25 <em>x3</em>.',
      '<em>Gold coins</em> are worth 2, but they sit in risky spots: right above a bird or high over a cactus.',
      'Every run brings <em>3 missions</em> (see them in the pause menu) that pay coins when done.',
      'Every week there are <em>3 weekly challenges</em> (<em>Daily</em> button in the menu) that add up all your runs of the week and give 300–400 coins.',
      'A <em>ghost</em> of your animal runs where your record ends: overtake it for a new record!',
      'After a run, <em>Challenge a friend</em> sends a link with your score: your friend runs the <em>same course</em>, with your silhouette marking where you ended. Duels do not enter the ranking.',
      'At the end of each zone a <em>boss</em> arrives: a wave of its moving obstacle (sandstorm, avalanche, rush hour...). Reach the next zone to beat it: <em>+100 points</em>.',
      '<em>Bosses in person:</em> every 40 seconds of running or more, the boss itself comes out, with its own attacks. A <em>red strip</em> shows where: if it is low, jump; if it is high, stay on the ground. Catch the <em>bomb</em> it lets slip to throw it back: it loses an attack and drops twice the coins. Its prize is <em>multiplied by your combo</em>.',
      '<em>Bonus stage:</em> beating the second zone\'s boss (3000 points) opens a <em>portal</em> to a minigame, and later to another one every 2 minutes of running or more, always after a boss. Seven of them take turns, 40 seconds each: if you get caught, the run goes on and you keep what you got.',
      '<em>Maze:</em> swipe (or use the arrow keys) to eat everything without the birds catching you; with a <em>star</em> you can catch them. You can ask for several turns in a row ahead of time.',
      '<em>Crossing:</em> tap to go forward and swipe to go sideways (or use the arrow keys). Cross 3 stretches of lanes with 3 lives: each hit sends you back to the last safe strip.',
      '<em>Line of chicks:</em> swipe (or use the arrow keys) to gather 20 chicks, which follow you in a line. Step on it and those from there on run away. To go back, one swipe is enough: your animal <em>goes round on its own</em> without stepping on it. From lap 2 a bird crosses the yard and breaks it too.',
      '<em>Climb:</em> your animal jumps on its own: slide your finger sideways (or use the arrow keys) to go from platform to platform up to 70 metres before the <em>lava</em> does. You have 3 lives. Brown ones break when you step on them, and <em>springs</em> throw you higher.',
      '<em>Dig:</em> swipe and hold your finger (or the arrow keys) to dig, and let go to stop. Unearth 14 fossils with 3 lives. Dig below a <em>rock</em> and it shakes and falls: get out of the way. From lap 2 a <em>mole</em> crosses: avoid it, or drop a rock on it (+50).',
      '<em>Rain of eggs:</em> slide your finger sideways (or use the arrow keys) to catch them with the basket, and take them to the <em>nests</em> on the sides: they only count there. Gather 24. The basket holds 8, and golden ones are worth 3. A <em>rock</em> takes one of your 3 lives and breaks the ones you carry.',
      '<em>Pairs:</em> cards with animals, face down. At first you see them all for a moment; then turn them over two at a time (tap them, or arrows and space): two alike are yours. Find them all before time runs out: a miss takes no lives, only seconds. There are 8 pairs, and 9 from lap 2 on, when some cards also <em>swap places</em> after a miss.',
      'After the last zone another <em>lap</em> begins, each with its own weather: <em>wind</em> (gusts make your jumps float), <em>fog</em> (you see obstacles later), <em>storm</em> (more moving obstacles), and then in pairs. Zones come in <em>another order</em> and under a different light, and there are new obstacles: <em>pits</em> (lap 2), <em>red birds</em> that swoop down (lap 3) and <em>falling rocks</em> that land where their shadow is (lap 4). Each lap pays 50 to 150 coins, and its bosses last longer, bring birds and give <em>+200 points</em>.',
      '<em>Surprise events</em> (from lap 2): <em>coin rain</em>, <em>low gravity</em>, a <em>flock</em> of birds or a <em>blackout</em>. They last a few seconds, and getting through them gives <em>+100 points</em>.',
      '<em>Perks:</em> completing a lap lets you choose <em>1 of 3</em>, and it lasts the whole run: shields, double coins, double jump, second life... The ones you have are shown at the bottom right and in the pause menu.',
      '<em>Mode</em> button in the menu: <em>Hard</em> (faster, more birds; marked HARD in the ranking) or <em>Zen</em> (you cannot lose and can start in a zone or lap you have reached; nothing counts: great for practice).',
      'Each animal keeps its <em>own record</em>.',
      'If the game feels too fast, lower the <em>speed</em> in the menu or the pause screen.',
      '<em>Cat:</em> save the second jump to fix a short one.',
      '<em>Penguin:</em> every point is worth 50% more: great for climbing the ranking.',
      '<em>Chicken:</em> hold while falling to glide over groups of cacti.',
    ]);
    if (HALLOWEEN) t.unshift(L('<em>Halloween</em> (hasta el 2 de noviembre): murciélagos, caramelos, calabazas, la zona <em>Cementerio</em> después del volcán, y sombreros y colores de temporada en la tienda. El 31 hay un reto especial.',
      '<em>Halloween</em> (until November 2): bats, candies, pumpkins, the <em>Graveyard</em> zone after the volcano, and seasonal hats and colors in the shop. On the 31st there is a special challenge.'));
    if (CHRISTMAS) t.unshift(L('<em>Navidad</em> (hasta el 6 de enero): nieva en todas las zonas, las monedas son <em>regalos</em>, salen árboles de Navidad entre los obstáculos, la zona <em>Polo Norte</em> llega después del volcán, y hay gorros y colores de temporada en la tienda. Hay retos especiales el 25, en <em>Nochevieja</em> (fuegos artificiales y las 12 uvas) y el día de <em>Reyes</em>.',
      '<em>Christmas</em> (until January 6): it snows in every zone, coins are <em>presents</em>, Christmas trees show up among the obstacles, the <em>North Pole</em> zone comes after the volcano, and there are seasonal hats and colors in the shop. There are special challenges on the 25th, on <em>New Year\'s Eve</em> (fireworks and the 12 grapes) and on <em>Three Kings</em> day (January 6).'));
    return '<ul class="tips">' + t.map((x) => '<li>' + bullet + '<p>' + x + '</p></li>').join('') + '</ul>';
  },
};
function renderHelp(tab) {
  helpBody.innerHTML = HELP[tab]();
  helpBody.scrollTop = 0;
  help.querySelectorAll('.tab').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  helpBody.querySelectorAll('i[data-icon]').forEach((el) => setIcon(el, el.dataset.icon));
  helpBody.querySelectorAll('[data-sprite]').forEach((el) => {
    el.appendChild(spriteCanvas(el.dataset.sprite === 'cactus' ? cactusImg : (HALLOWEEN ? batImgs : birdImgs)[0], 2));
  });
  helpBody.querySelectorAll('[data-animal]').forEach((el) => {
    const a = ANIMALS.find((x) => x.id === el.dataset.animal);
    el.querySelector('.face').appendChild(spriteCanvas(a.frames[0], 3));
  });
}
function openHelp() { renderHelp('controls'); help.hidden = false; $('help-close').focus(); }
function closeHelp() { help.hidden = true; if (inGame) $('resume').focus(); else $('help-btn').focus(); }
help.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => renderHelp(b.dataset.tab)));
$('help-close').addEventListener('click', closeHelp);
$('help-btn').addEventListener('click', openHelp);
$('help-btn2').addEventListener('click', openHelp);

/* ---------- share ---------- */
const shareBtn = $('share-btn');
let shareWanted = false;                            // a run just ended and is worth sharing
const shareLabel = () => (runMode === 'zen' ? L('Compartir', 'Share') : L('Retar a un amigo', 'Challenge a friend'));   // zen runs have no score worth a duel
function refreshShare() { shareBtn.querySelector('span').textContent = shareLabel(); shareBtn.hidden = !(shareWanted && !paused); }   // hidden behind the pause menu
function showShare(on) { shareWanted = on; refreshShare(); }
function flashShare(msg) {
  const span = shareBtn.querySelector('span');
  span.textContent = msg;
  setTimeout(() => { span.textContent = shareLabel(); }, 1800);
}
async function shareRun() {
  const pts = Math.floor(score), zen = runMode === 'zen', back = duel && duelBeat;   // back: a won duel is sent back as a rematch
  const text = zen ? L('Juega conmigo a DinoPixel', 'Come and play DinoPixel')
    : (back ? L('¡Duelo ganado! ', 'Duel won! ') : '') + L('He llegado a ' + pts + ' puntos con ' + animal.name + ' en DinoPixel. ¿Puedes superarme en el mismo recorrido?', 'I scored ' + pts + ' points with the ' + animal.name.toLowerCase() + ' in DinoPixel. Can you beat me on the same course?');
  const url = zen ? location.origin + '/' : duelLink(runSeed, score, animal, runMode === 'hard', nick);
  try {
    if (navigator.share) { await navigator.share({ title: 'DinoPixel', text, url }); stats.shared = 1; checkAch(); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }       // user closed the share sheet
  try { await navigator.clipboard.writeText(text + ' ' + url); flashShare(L('¡Copiado!', 'Copied!')); stats.shared = 1; checkAch(); } catch { flashShare(L('No se pudo copiar', 'Could not copy')); }
}
shareBtn.addEventListener('click', shareRun);

/* ---------- achievements screen ---------- */
const achEl = $('ach'), achBody = $('ach-body');
let achTab = 'ach';
function fmtTime(sec) {
  const m = Math.floor(sec / 60), h = Math.floor(m / 60);
  return h ? h + ' h ' + (m % 60) + ' min' : m ? m + ' min' : Math.floor(sec) + ' s';
}
const num = (n) => Math.floor(n).toLocaleString(LOCALE);
function renderStats() {
  const done = ACH.filter((a) => ach[a.id]).length;
  const rows = [
    [L('Partidas jugadas', 'Runs played'), num(stats.runs)], [L('Tiempo jugado', 'Time played'), fmtTime(stats.timeSec)], [L('Mejor puntuación', 'Best score'), num(best)],
    [L('Saltos', 'Jumps'), num(stats.jumps)], [L('Obstáculos esquivados', 'Obstacles dodged'), num(stats.dodged)], [L('Pájaros esquivados', 'Birds dodged'), num(stats.birds)],
    [L('Monedas recogidas', 'Coins collected'), num(stats.coins)], [L('Monedas gastadas', 'Coins spent'), num(stats.spent)],
    [L('Monedas de premios', 'Prize coins'), num(stats.bonus)], [L('Retos diarios completados', 'Daily challenges done'), num(stats.dailyDone)], [L('Retos semanales completados', 'Weekly challenges done'), num(stats.weeklyDone || 0)], [L('Racha de retos', 'Challenge streak'), num(stats.dailyStreak) + (stats.dailyStreak === 1 ? L(' día', ' day') : L(' días', ' days'))],
    [L('Misiones completadas', 'Missions done'), num(stats.missions || 0)], [L('Jefes de zona superados', 'Zone bosses beaten'), num(stats.bosses || 0)], [L('Laberintos completados', 'Mazes cleared'), num(stats.mazes || 0)], [L('Cruces completados', 'Crossings cleared'), num(stats.crosses || 0)], [L('Filas de pollitos completas', 'Lines of chicks completed'), num(stats.chicks || 0)], [L('Subidas completadas', 'Climbs completed'), num(stats.climbs || 0)], [L('Excavaciones completadas', 'Digs completed'), num(stats.digs || 0)], [L('Lluvias de huevos completadas', 'Rains of eggs completed'), num(stats.eggs || 0)], [L('Fases de parejas completadas', 'Pairs stages completed'), num(stats.memos || 0)], [L('Duelos ganados', 'Duels won'), num(stats.duels || 0)], [L('Mejor combo', 'Best combo'), num(stats.bestCombo || 0)], [L('Vuelta más alta', 'Highest lap'), num(stats.bestLap || 1)],
    [L('Logros', 'Achievements'), done + '/' + ACH.length], [L('Animales', 'Animals'), ANIMALS.filter(unlocked).length + '/' + ANIMALS.length],
  ];
  const tbl = document.createElement('table'); tbl.className = 'stats';
  rows.forEach(([k, v]) => { const tr = tbl.insertRow(); tr.insertCell().textContent = k; tr.insertCell().textContent = v; });
  const h = document.createElement('h3'); h.textContent = L('Récord por animal', 'Record per animal');
  const grid = document.createElement('div'); grid.className = 'recs';
  ANIMALS.forEach((a) => {
    const open = unlocked(a), cell = document.createElement('div'); cell.className = 'rec' + (open ? '' : ' locked');
    const c = spriteCanvas(lookOf(a).frames[0], 2);
    const p = document.createElement('p'); p.textContent = (open ? a.name : '???') + ' ' + num(animalBest[a.id]);
    cell.append(c, p); grid.appendChild(cell);
  });
  achBody.replaceChildren(tbl, h, grid);
}
function renderAchOrStats() {
  $('ach-tabs').querySelectorAll('.tab').forEach((b) => b.classList.toggle('on', b.dataset.atab === achTab));
  if (achTab === 'stats') { $('ach-count').textContent = ACH.filter((a) => ach[a.id]).length + '/' + ACH.length; renderStats(); } else renderAch();
}
$('ach-tabs').querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => { achTab = b.dataset.atab; renderAchOrStats(); }));
function renderAch() {
  const done = ACH.filter((a) => ach[a.id]).length;
  $('ach-count').textContent = done + '/' + ACH.length;
  achBody.replaceChildren();
  const grid = document.createElement('div'); grid.className = 'achs';
  // earned ones first, then by how close they are
  const order = [...ACH].sort((a, b) => (!!ach[b.id] - !!ach[a.id]) || (Math.min(1, b.val() / b.goal) - Math.min(1, a.val() / a.goal)));
  order.forEach((a) => {
    const got = !!ach[a.id], v = Math.min(a.val(), a.goal);
    const row = document.createElement('div'); row.className = 'ach' + (got ? ' got' : '');
    const ic = document.createElement('i'); ic.dataset.icon = got ? 'medal' : 'lock'; setIcon(ic, ic.dataset.icon);
    const txt = document.createElement('p');
    const em = document.createElement('em'); em.textContent = a.name;
    const prog = document.createElement('span'); prog.className = 'req';
    prog.textContent = got ? L('Conseguido', 'Earned') : v + ' / ' + a.goal;
    txt.append(em, document.createElement('br'), a.desc, document.createElement('br'), prog);
    row.append(ic, txt);
    if (!got && a.goal > 1) {                         // progress bar
      const bar = document.createElement('div'); bar.className = 'bar';
      const fill = document.createElement('div'); fill.style.width = Math.floor(100 * v / a.goal) + '%';
      bar.appendChild(fill); txt.appendChild(bar);
    }
    grid.appendChild(row);
  });
  achBody.appendChild(grid);
}
function openAch() { achTab = 'ach'; renderAchOrStats(); achEl.hidden = false; $('ach-close').focus(); }
function closeAch() { achEl.hidden = true; (inGame ? $('resume') : $('ach-btn')).focus(); }
$('ach-btn').addEventListener('click', openAch);
$('ach-btn2').addEventListener('click', openAch);
$('ach-close').addEventListener('click', closeAch);

/* ---------- shop: spend coins on animals (early unlock) and colour skins ---------- */
const shopEl = $('shop'), shopBody = $('shop-body'), shopMsg = $('shop-msg');
let shopTab = 'animals';
const animalPrice = (a) => Math.round(a.unlock / 10);
function spend(price) {
  if (balance() < price) return false;
  stats.spent += price;
  saveStats();
  return true;
}
function setSkin(id, skinId) {
  skinSel[id] = skinId;
  store.set('dp-skin-' + id, skinId);
  refreshPicker();
}
function setGear(id, gearId) {
  gearSel[id] = gearId;
  store.set('dp-gear-' + id, gearId);
  refreshPicker();
}
function setHat(id, hatId) {
  hatSel[id] = hatId;
  store.set('dp-hat-' + id, hatId);
  refreshPicker();
}
function shopRow(img, title, sub, btn) {
  const row = document.createElement('div'); row.className = 'item';
  const face = document.createElement('span'); face.className = 'face'; face.appendChild(img);
  const p = document.createElement('p');
  const em = document.createElement('em'); em.textContent = title;
  p.append(em, document.createElement('br'), sub);
  row.append(face, p);
  if (btn) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'small buy';
    if (btn.price) {
      b.innerHTML = iconSvg('coin');
      b.append(' ' + btn.price.toLocaleString(LOCALE));
      if (balance() < btn.price) b.classList.add('short');
    } else b.textContent = btn.label;
    b.addEventListener('click', () => {
      if (btn.price && !spend(btn.price)) { shopMsg.textContent = L('Te faltan ', 'You need ') + (btn.price - balance()).toLocaleString(LOCALE) + L(' monedas.', ' more coins.'); return; }
      if (btn.price) sfx.power();
      shopMsg.textContent = btn.action() || '';
      cloudSaveSoon();
      renderShop();
    });
    row.appendChild(b);
  }
  return row;
}
function renderShop() {
  $('shop-balance').textContent = balance().toLocaleString(LOCALE);
  showCoins();
  $('shop-tabs').querySelectorAll('.tab').forEach((b) => b.classList.toggle('on', b.dataset.stab === shopTab));
  const list = document.createElement('div'); list.className = 'shop';
  if (shopTab === 'animals') {
    ANIMALS.filter((a) => a.unlock > 0).forEach((a) => {
      const open = unlocked(a);
      list.appendChild(shopRow(spriteCanvas(a.frames[0], 3), a.name,
        ABILITY[a.id][0] + (open ? L(' - desbloqueado', ' - unlocked') : L(' - o llega a ', ' - or reach ') + a.unlock.toLocaleString(LOCALE) + L(' puntos', ' points')),
        open ? null : { price: animalPrice(a), action: () => {
          bought.push(a.id); store.set('dp-bought', JSON.stringify(bought));
          refreshPicker(); checkAch();
          return L('¡' + a.name + ' desbloqueado!', a.name + ' unlocked!');
        } }));
    });
  } else if (shopTab === 'gear') {
    const a = animal;                                   // gear is chosen for the animal selected in the menu, one at a time
    const note = document.createElement('p'); note.className = 'note';
    note.textContent = L('Accesorios para: ' + a.name + ' (cada uno tiene un poder; se compra una vez y sirve para todos los animales)', 'Gear for: ' + a.name + ' (each one has a power; buy it once and use it on every animal)');
    list.appendChild(note);
    GEAR.forEach((g) => {
      const owned = g.price === 0 || ownedGear.includes(g.id), using = gearOf(a.id) === g.id;
      list.appendChild(shopRow(spriteCanvas(dressedLooks(a, skinOf(a.id), hatOf(a.id), g.id).frames[0], 3), g.name,
        (g.desc ? g.desc + ' - ' : '') + (using ? L('En uso', 'In use') : owned ? L('Comprado', 'Owned') : g.price + L(' monedas', ' coins')),
        using ? null : owned ? { label: L('Usar', 'Use'), action: () => { setGear(a.id, g.id); return g.id === 'none' ? a.name + L(' ya no lleva accesorio.', ' has no gear now.') : a.name + L(' lleva ', ' wears: ') + g.name.toLowerCase() + '.'; } }
          : { price: g.price, action: () => {
            ownedGear.push(g.id); store.set('dp-gear', JSON.stringify(ownedGear));
            setGear(a.id, g.id);
            return L('¡' + g.name + ' comprado!', g.name + ' bought!');
          } }));
    });
  } else if (shopTab === 'upg') {
    const note = document.createElement('p'); note.className = 'note';
    note.textContent = L('Mejoras para todas las partidas y todos los animales. Cada nivel cuesta más.', 'Upgrades for every run and every animal. Each level costs more.');
    list.appendChild(note);
    const icon = { magnet: MAGNET_IMG, power: SHIELD_IMG, gold: COIN_IMGS[0] };
    UPGRADES.forEach((u) => {
      const lv = upg[u.id], max = lv >= UPG_MAX;
      list.appendChild(shopRow(spriteCanvas(icon[u.id], 3), u.name,
        u.desc + ' - ' + L('Nivel ', 'Level ') + lv + ' / ' + UPG_MAX + ' ' + '■'.repeat(lv) + '□'.repeat(UPG_MAX - lv),
        max ? null : { price: UPG_PRICE[lv], action: () => {
          upg[u.id] = lv + 1; store.set('dp-upg', JSON.stringify(upg));
          return L(u.name + ': nivel ' + (lv + 1) + '!', u.name + ': level ' + (lv + 1) + '!');
        } }));
    });
  } else if (shopTab === 'hats') {
    const a = animal;                                   // hats are chosen for the animal selected in the menu
    const note = document.createElement('p'); note.className = 'note';
    note.textContent = L('Sombreros para: ' + a.name + ' (cada sombrero se compra una vez y sirve para todos los animales)', 'Hats for: ' + a.name + ' (buy each hat once and use it on every animal)');
    list.appendChild(note);
    HATS.filter((h) => inSeason(h, ownedHats)).forEach((h) => {
      const owned = h.price === 0 || ownedHats.includes(h.id), using = hatOf(a.id) === h.id;
      list.appendChild(shopRow(spriteCanvas(dressedLooks(a, skinOf(a.id), h.id, gearOf(a.id)).frames[0], 3), h.name,
        using ? L('En uso', 'In use') : owned ? L('Comprado', 'Owned') : h.price + L(' monedas', ' coins') + (h.season ? L(' - solo en ', ' - ') + SEASON_NAME[h.season] + L('', ' only') : ''),
        using ? null : owned ? { label: L('Usar', 'Use'), action: () => { setHat(a.id, h.id); return h.id === 'none' ? a.name + L(' ya no lleva sombrero.', ' has no hat now.') : a.name + L(' lleva ', ' wears: ') + h.name.toLowerCase() + '.'; } }
          : { price: h.price, action: () => {
            ownedHats.push(h.id); store.set('dp-hats', JSON.stringify(ownedHats));
            setHat(a.id, h.id);
            return L('¡' + h.name + ' comprado!', h.name + ' bought!');
          } }));
    });
  } else {
    const a = animal;                                   // skins are chosen for the animal selected in the menu
    const note = document.createElement('p'); note.className = 'note';
    note.textContent = L('Colores para: ' + a.name + ' (cada color se compra una vez y sirve para todos los animales)', 'Colors for: ' + a.name + ' (buy each color once and use it on every animal)');
    list.appendChild(note);
    SKINS.filter((sk) => inSeason(sk, ownedSkins)).forEach((sk) => {
      const owned = sk.price === 0 || ownedSkins.includes(sk.id), using = skinOf(a.id) === sk.id;
      list.appendChild(shopRow(spriteCanvas(dressedLooks(a, sk.id, hatOf(a.id), gearOf(a.id)).frames[0], 3), sk.name,
        using ? L('En uso', 'In use') : owned ? L('Comprado', 'Owned') : sk.price + L(' monedas', ' coins') + (sk.season ? L(' - solo en ', ' - ') + SEASON_NAME[sk.season] + L('', ' only') : ''),
        using ? null : owned ? { label: L('Usar', 'Use'), action: () => { setSkin(a.id, sk.id); return a.name + L(' ahora es ', ' is now ') + sk.name.toLowerCase() + '.'; } }
          : { price: sk.price, action: () => {
            ownedSkins.push(sk.id); store.set('dp-skins', JSON.stringify(ownedSkins));
            setSkin(a.id, sk.id);
            return L('¡Color ' + sk.name + ' comprado!', sk.name + ' color bought!');
          } }));
    });
  }
  shopBody.replaceChildren(list);
}
function openShop() { shopTab = 'animals'; shopMsg.textContent = ''; renderShop(); shopEl.hidden = false; $('shop-close').focus(); }
function closeShop() { shopEl.hidden = true; $('shop-btn').focus(); }
$('shop-tabs').querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => { shopTab = b.dataset.stab; shopMsg.textContent = ''; renderShop(); }));
$('shop-close').addEventListener('click', closeShop);
$('shop-btn').addEventListener('click', openShop);
$('wallet').addEventListener('click', openShop);
$('wallet').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openShop(); } });
checkAch(true);                                       // mark what you already earned (no banners on load)
document.addEventListener('visibilitychange', () => { if (document.hidden) saveStats(); });
window.addEventListener('pagehide', saveStats);
