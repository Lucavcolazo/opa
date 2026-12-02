// ============================================================
//  Contenido de la galería. Esto es lo único que hay que editar.
// ============================================================
//
//  tipo:     'foto' o 'video'
//  archivo:  dónde está la foto o el video (carpeta assets/obras).
//            Los videos van sin audio, con su primer cuadro al lado (.jpg),
//            y arrancan cuando te acercás a mirarlos.
//  titulo, texto: lo que dice la placa al lado del cuadro
//
//  Si un archivo todavía no existe, se muestra un cuadro de prueba.

window.GALERIA = {
  titulo: 'opa',
  subtitulo: 'una galería de nosotros',

  obras: [
    {
      tipo: 'foto',
      archivo: 'assets/obras/foto-1.jpg',
      titulo: 'Estudio en el Polo',
      texto: 'Tan linda estudiandoo',
    },
    {
      tipo: 'video',
      archivo: 'assets/obras/video-1.mp4',
      titulo: 'Video en el atardecer',
      texto: 'taaan linda con el atardecer',
    },
    {
      tipo: 'foto',
      archivo: 'assets/obras/foto-2.jpg',
      titulo: 'Posando en el atardecer',
      texto: 'aya que no me gustan las fotos, mira lo linda que salis',
    },
    {
      tipo: 'foto',
      archivo: 'assets/obras/foto-3.jpg',
      titulo: 'Selfie feliz',
      texto: 'no me acuerdo que paso aca pero estas muy feliz kkk',
    },
    {
      tipo: 'video',
      archivo: 'assets/obras/video-2.mp4',
      titulo: 'Lluvia post Polo',
      texto: 'que cagada todos mojados',
    },
    {
      tipo: 'video',
      archivo: 'assets/obras/video-3.mp4',
      titulo: 'AAAAh me van a robar',
      texto: 'me robaron ayuda',
    },
    {
      tipo: 'foto',
      archivo: 'assets/obras/foto-4.jpg',
      titulo: 'Ratoncio Zzzzz',
      texto: 'Zzzzz',
    },
  ],

  // música ambiente: suena de fondo mientras caminás, una después de la otra.
  // Se pausa y se salta desde el reproductor de abajo a la izquierda.
  // archivo: el mp3 (carpeta assets/canciones) · tema: cómo querés que aparezca
  musica: [
    { archivo: 'assets/canciones/cancion-1.mp3', tema: 'TV Girl — Cigarettes out the Window' },
    { archivo: 'assets/canciones/cancion-2.mp3', tema: 'Misfits — Dig Up Her Bones' },
    { archivo: 'assets/canciones/cancion-3.mp3', tema: 'Black Sabbath — Planet Caravan' },
  ],

  // el último cuadro: la escena de las hamacas, en la que se puede entrar
  final: {
    titulo: 'Solo dale clic',
    texto: 'Este cuadro se puede entrar.',
    // la canción de adentro. No está en la lista del salón hasta que entrás:
    // al salir sigue sonando y, cuando termina, siguen las otras.
    cancion: { archivo: 'hamacas/musica.mp3', tema: 'Cigarettes After Sex — Apocalypse' },
  },

  // los personajes, por partes (cada carpeta en assets/personaje tiene
  // cuerpo, cuerpo-espalda, piernas-quieta, piernas-paso y piernas-cruce).
  // solape: cuánto baja el cuerpo sobre las piernas, en píxeles de la imagen.
  // escala: para emparejar alturas (ella apenas más alta que él).
  personajes: [
    { carpeta: 'assets/personaje/chico', solape: 28 },
    { carpeta: 'assets/personaje/chica', solape: 58, escala: 1.14 },
  ],
};
