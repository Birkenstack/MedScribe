/**
 * MedScribe — Firebase Configuration
 * Initialize Firebase for Federated Learning backend.
 * 
 * To set up:
 * 1. Go to https://console.firebase.google.com
 * 2. Create a project called "medscribe-fl"
 * 3. Enable Firestore Database (start in test mode)
 * 4. Copy your config values below
 * 5. The FL service will automatically connect
 */
import { initializeApp, getApp, getApps } from 'firebase/app';
import {
    getFirestore,
    collection,
    doc,
    getDoc,
    getDocs,
    setDoc,
    addDoc,
    updateDoc,
    query,
    orderBy,
    limit,
    where,
    onSnapshot,
    serverTimestamp,
    Timestamp,
    increment,
} from 'firebase/firestore';

// ─── Firebase Config ────────────────────────────────
// Replace with your own Firebase project config
const firebaseConfig = {
    apiKey: "AIzaSyC2NvsFB9d1rCISluwjlqWXaeiywOoBemw",
    authDomain: "hamza2-51ce6.firebaseapp.com",
    projectId: "hamza2-51ce6",
    storageBucket: "hamza2-51ce6.firebasestorage.app",
    messagingSenderId: "983002005193",
    appId: "1:983002005193:web:b6f89b9818af1443ef1718",
    measurementId: "G-GKCTT9XHW2",
};

// Initialize Firebase (only once)
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
const db = getFirestore(app);

// ─── Firestore Collections ──────────────────────────
export const flRoundsCollection = collection(db, 'fl_rounds');
export const flSignalsCollection = collection(db, 'fl_signals');
export const flAdaptersCollection = collection(db, 'fl_adapters');
export const flDevicesCollection = collection(db, 'fl_devices');

export {
    db,
    doc,
    getDoc,
    getDocs,
    setDoc,
    addDoc,
    updateDoc,
    query,
    orderBy,
    limit,
    where,
    onSnapshot,
    serverTimestamp,
    Timestamp,
    increment,
    collection,
};

// ─── Device ID ──────────────────────────────────────
// Each device gets a unique persistent ID
import AsyncStorage from '@react-native-async-storage/async-storage';

let cachedDeviceId: string | null = null;

export async function getDeviceId(): Promise<string> {
    if (cachedDeviceId) return cachedDeviceId;

    let deviceId = await AsyncStorage.getItem('@medscribe_device_id');
    if (!deviceId) {
        deviceId = `device-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        await AsyncStorage.setItem('@medscribe_device_id', deviceId);
    }
    cachedDeviceId = deviceId;
    return deviceId;
}
