# DROWNED

Terror analógico en primera persona en un complejo acuático sin salida.

## Partidas guardadas

Hay un autoguardado y tres ranuras (desde el menú de pausa, Esc). Se guarda solo cada 45 segundos, al recoger una cinta,
al pulsar el botón y al pausar. No se puede guardar durante una persecución ni con el Bañero encima. Las partidas viven en
el almacenamiento del navegador: si se borran sus datos, o se abre el juego en otro navegador, no aparecen.

## Jugar
Doble clic en `index.html` (Chrome o Edge). Necesita internet la primera vez: Three.js se carga desde jsDelivr.
Usa auriculares.

## Objetivo
Un solo mapa de 46 zonas. Recoge las 28 cintas y vuelve a **Los Anillos**: algo se abre al final.

Cada partida nueva empieza en la recepción.

**El hombre** te observa siempre desde lejos. Cuando entres en la última zona que te quedaba por explorar, sale a por ti:
corre (Shift) o métete en una piscina. No entra en el agua; se queda mirando desde el borde y luego se va.

**El Bañero** es un autómata socorrista gigante que duerme al fondo de su sala. Si pulsas (E) el botón rojo que tiene
delante, despierta y ya no deja de seguirte, de sala en sala y sin apartar la mirada. Si te alcanza,
te lleva al agua y te ahoga. Va a tu mismo ritmo (si corres, corre; si andas, anda), así que corriendo no le sacas ventaja.
Se agacha para pasar por las puertas y se encoge bajo los techos bajos. Recargar la página lo vuelve a dormir.

## Carteles
Cada zona tiene el cartel de `Squashes.png`. La imagen va copiada dentro de `js/sign-image.js` (el navegador no deja
leerla como archivo al abrir con doble clic): si cambias el PNG, hay que regenerar ese archivo.

## Controles
| Tecla | Acción |
|---|---|
| WASD | Moverse / nadar hacia donde miras |
| Shift | Correr / brazada fuerte |
| Espacio | Saltar / subir en el agua |
| C o Q | Agacharse / bucear |
| F | Linterna |
| E | Recoger cinta / pulsar el botón |
| M | Plano |
| Esc | Pausa |

Para salir del agua, nada hacia el borde.

## Agua y nado
- Nado a braza (con Shift, crol): cada brazada empuja y luego el cuerpo se desliza. Sin pulsar nada te mantienes a flote.
- Las manos, el cuerpo, las gotas y los chapuzones hacen ondas reales en la superficie (`js/water.js`).
- Desde abajo la superficie es un espejo salvo en la ventana de luz; hay haces de luz, burbujas y sedimento.
- Brazos en primera persona en `js/arms.js`.

## Las 46 zonas
Atrio de las columnas, Canal de nado, Jardín inundado, Corredor de toboganes, Sala de los desagües,
La escalera que no llega, Los anillos, Sala de los ojos, El remolino, El pozo amarillo,
Catedral de arcos, Sala de la tarde, Corredor del mediodía, La fosa.

Ala norte: La orilla curva, Salón de ámbar, Los umbrales, Baños de niebla, La escala, Azotea de medianoche,
Galería rosa, La hélice, Las costillas, Los puentes de barro, El lucernario, El cielo pintado, El coliseo de agua,
Las piscinas sin fin, La cisterna azul, El río lento, El parque de las mil luces, Algo debajo.

Ala este: Los balcones, La pasarela, La galería infinita, El mirador rosa, El baño rosa, Las duchas blancas,
El patio de la luna. Desde el patio se entra en **La sala del Bañero**.

Ala oeste: Cámara 3, Los aseos, El patio de las ventanas, El bosque sumergido, La sala del rostro, El estanque grande.

## Los niños
Flotan boca abajo o esperan en el fondo. Si uno te agarra mientras nadas, pulsa Espacio varias veces.

Si los tocas no desaparecen: se mueven como un cuerpo sin vida (`js/ragdoll.js`), con peso, flotación y choques.

## Revisión
- `index.html?shot=<id>` abre la vista de una zona (ids en `js/zones.js`).
- `index.html?test=1` comprueba puertas, cintas, nado y una partida completa.
- `&q=low|med|high` fija la calidad.
- `&bot=12` muestra al Bañero ya despierto; con `&botat=x,y,z` se elige dónde está (junto a `?cam=`).
- `?cam=x,y,z,yaw,pitch&sim=60&keys=KeyW` coloca al jugador y deja correr el juego (para revisar el nado).

**La recepción** está en el extremo sur, detrás del atrio: puerta de la calle, taquilla, mostrador, torniquetes y el cartel gigante.
Cada partida nueva empieza ahí, con el plano del complejo y el panel de atracciones. Las atracciones se apuntan en la lista `GAME.ATTRACTIONS` de `js/reception.js`.

Al empezar no hay luz en ningún sitio y la puerta de las piscinas está cerrada con una persiana. Sube la palanca del cuadro "LUZ GENERAL" (E), junto a la puerta de la calle (lo delata un piloto rojo).

**El Salto** (atracción 2) está entre las piscinas; se entra desde La Galería Infinita (pared este, cruzando los arcos). Se sube por una escalera junto a la puerta: cuatro calles a 3 m sobre agua negra con bloques, vigas, una torre, plataformas móviles y rojas que se hunden, y 10 puntos de reaparición. Las plataformas cuelgan del techo con cables: se mecen, se hunden con tu peso y retroceden al saltar. Si caes, una cabeza te traga y te escupe en el último punto. Espacio salta; Shift llega más lejos.