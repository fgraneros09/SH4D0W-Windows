import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import {
  getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signOut, onAuthStateChanged, deleteUser
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import {
  getFirestore, doc, getDoc, setDoc, updateDoc, deleteDoc, runTransaction,
  collection, query, where, orderBy, onSnapshot, addDoc,
  serverTimestamp, writeBatch
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDpOEVWy6K1v41LqlbzZh-qrGSFpZ084ic",
  authDomain: "sh4d0w-84cb1.firebaseapp.com",
  projectId: "sh4d0w-84cb1",
  storageBucket: "sh4d0w-84cb1.firebasestorage.app",
  messagingSenderId: "1006433099738",
  appId: "1:1006433099738:web:496f27f8a0bc6624deaae3",
  measurementId: "G-7GYGKKRN53"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const api = {
  app, auth, db, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signOut, onAuthStateChanged, deleteUser, doc, getDoc, setDoc, updateDoc,
  runTransaction, collection, query, where, orderBy, onSnapshot, addDoc, deleteDoc,
  serverTimestamp, writeBatch
};
window.SH4D0W_FIREBASE = api;
window.dispatchEvent(new CustomEvent("shadow-firebase-ready", { detail: api }));
