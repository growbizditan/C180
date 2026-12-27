import { initializeApp, deleteApp } from 'https://www.gstatic.com/firebasejs/12.8.0/firebase-app.js';
import { getAuth, initializeAuth, inMemoryPersistence } from 'https://www.gstatic.com/firebasejs/12.8.0/firebase-auth.js';
import { initializeFirestore, getFirestore } from 'https://www.gstatic.com/firebasejs/12.8.0/firebase-firestore.js';
export { onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, deleteUser, reauthenticateWithCredential, EmailAuthProvider } from 'https://www.gstatic.com/firebasejs/12.8.0/firebase-auth.js';
export { doc, collection, getDoc, setDoc, updateDoc, deleteDoc, addDoc, onSnapshot, serverTimestamp, writeBatch } from 'https://www.gstatic.com/firebasejs/12.8.0/firebase-firestore.js';
// 这些是网页用的公开识别码，不是密码。谁能读资料由 firestore.rules 决定。
const cfg = {"apiKey":"AIzaSyCcjQ7BP-L-VQ-2sTv-fLXZjLgAfXwKjws","authDomain":"ditan-c180.firebaseapp.com","projectId":"ditan-c180","storageBucket":"ditan-c180.firebasestorage.app","messagingSenderId":"357175799957","appId":"1:357175799957:web:13734617c12b9860f7ab9c"}, app = initializeApp(cfg);
export const auth = getAuth(app), db = initializeFirestore(app, { ignoreUndefinedProperties: true });
// 换号码时用的第二个连接，不会动到现在的登录
export const second = () => { const b = initializeApp(cfg, 'move' + Date.now()); return { auth: initializeAuth(b, { persistence: inMemoryPersistence }), db: getFirestore(b), close: () => deleteApp(b) }; };
