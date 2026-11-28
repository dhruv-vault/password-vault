import './style.css';
import { IndexedDbStore, requestPersistentStorage } from './storage/local-store';
import { App } from './ui/app';

const root = document.getElementById('app');
if (root) {
  void requestPersistentStorage();
  const app = new App({ root, store: new IndexedDbStore() });
  void app.start().then(() => {
    root.dataset.ready = 'true';
  });
}
