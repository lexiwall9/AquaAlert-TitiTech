/** Punto de entrada: instancia el Modelo, la Vista raíz y el Controlador MVC. */
import { AquaModel } from './models/AquaModel.js';
import { AppView } from './views/AppView.js';
import { AppController } from './controllers/AppController.js';

const model = new AquaModel();
await model.initializeHistoricalData();
const view = new AppView(document.querySelector('#app'));
const controller = new AppController(model, view);
controller.init();
