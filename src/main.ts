// MessWerk 3D — UI entry. Modules under src/app/ are the split of the former main.ts.
import { MW } from './app/mw';
import type { DialogProvider } from './app/types';
import './app/geomdraw';
import './app/chrome';
import './app/ribbon';
import './app/samples';
import './app/pointer';
import './app/hover';
import './app/modebar';
import './app/preview';
import './app/distance';
import './app/analyze';
import './app/select';
import './app/datums';
import './app/tolui';
import './app/reportui';
import './app/phone';
import './app/render';
import './app/viewnav';
import './app/viewmenu';
import './app/contextmenu';
import './app/projectio';
import './app/help';
import './app/quickstartui';
import './app/training';
import './app/polyeditui';
import './app/curvenet';
import './app/csysui';
import './app/constructui';
import './app/histui';
import './app/alignui';
import './app/colormapui';
import './app/weldui';
import './app/boot';

export function registerDialog(p: DialogProvider, before = 'model') {
  return MW.registerDialog(p, before);
}
