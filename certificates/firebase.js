import { firebaseConfig, configured } from './firebase-config.js';
const version = '11.10.0';
export async function connect() {
  if (!configured) throw new Error('Configura Firebase primero (certificates/firebase-config.js).');
  const [a, f, auth] = await Promise.all([
    import('https://www.gstatic.com/firebasejs/' + version + '/firebase-app.js'),
    import('https://www.gstatic.com/firebasejs/' + version + '/firebase-firestore.js'),
    import('https://www.gstatic.com/firebasejs/' + version + '/firebase-auth.js')
  ]);
  const app = a.getApps().length ? a.getApp() : a.initializeApp(firebaseConfig);
  return { f, auth, db: f.getFirestore(app), session: auth.getAuth(app) };
}
