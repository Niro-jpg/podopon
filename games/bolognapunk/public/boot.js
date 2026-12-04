// Ponte tra i moduli ES (tabellone 3D, carte pixel) e gli script classici del guscio.
import * as ART from './art.js';
import { createBoard } from './board3d.js';
window.ART = ART;
window.BOARD3D = { createBoard };
