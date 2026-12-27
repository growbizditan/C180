import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.8.0/firebase-app.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/12.8.0/firebase-auth.js';
import { initializeFirestore } from 'https://www.gstatic.com/firebasejs/12.8.0/firebase-firestore.js';
export { onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut } from 'https://www.gstatic.com/firebasejs/12.8.0/firebase-auth.js';
export { doc, collection, getDoc, setDoc, updateDoc, deleteDoc, addDoc, onSnapshot, serverTimestamp } from 'https://www.gstatic.com/firebasejs/12.8.0/firebase-firestore.js';
// 这些是网页用的公开识别码，不是密码。谁能读资料由 firestore.rules 决定。
const app = initializeApp({"apiKey":"AIzaSyCcjQ7BP-L-VQ-2sTv-fLXZjLgAfXwKjws","authDomain":"ditan-c180.firebaseapp.com","projectId":"ditan-c180","storageBucket":"ditan-c180.firebasestorage.app","messagingSenderId":"357175799957","appId":"1:357175799957:web:13734617c12b9860f7ab9c"});
export const auth = getAuth(app), db = initializeFirestore(app, { ignoreUndefinedProperties: true });
