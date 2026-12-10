import { getFirebase } from '../firebase/app';
import type { CartItem, CartState } from './cart';
import { isCartItem } from './cartStore';

export interface CartRemote {
  pull(uid: string): Promise<CartState>;
  /** One batch: each item is set at users/{uid}/cart/{appid}. */
  push(uid: string, items: CartItem[]): Promise<void>;
  saveSettings(uid: string, s: { region: string; language: string }): Promise<void>;
}

/** Builds a cart from pulled documents, dropping any that are malformed or whose appid does not match the id. */
export function cartFromDocs(docs: Array<{ id: string; data: unknown }>): CartState {
  const cart: CartState = {};
  for (const { id, data } of docs) {
    if (isCartItem(data) && String(data.appid) === id) cart[id] = toDoc(data);
  }
  return cart;
}

/** Exactly the CartItem fields, nothing else. */
function toDoc(i: CartItem): CartItem {
  return {
    appid: i.appid, name: i.name, headerImage: i.headerImage, addedAt: i.addedAt,
    priceAtAdd: i.priceAtAdd === null ? null : { final: i.priceAtAdd.final, currency: i.priceAtAdd.currency, formatted: i.priceAtAdd.formatted },
    carriedAt: i.carriedAt, updatedAt: i.updatedAt, deleted: i.deleted,
  };
}

/** Firestore adapter; Firebase is only loaded when one of its methods runs. */
export function firestoreCartRemote(): CartRemote {
  const fs = () => require('firebase/firestore') as typeof import('firebase/firestore');
  return {
    async pull(uid) {
      const { collection, getDocs } = fs();
      const snap = await getDocs(collection(getFirebase().db, 'users', uid, 'cart'));
      return cartFromDocs(snap.docs.map((d) => ({ id: d.id, data: d.data() })));
    },
    async push(uid, items) {
      const { doc, writeBatch } = fs();
      const { db } = getFirebase();
      const batch = writeBatch(db);
      for (const i of items) batch.set(doc(db, 'users', uid, 'cart', String(i.appid)), toDoc(i));
      await batch.commit();
    },
    async saveSettings(uid, s) {
      const { doc, serverTimestamp, setDoc } = fs();
      await setDoc(doc(getFirebase().db, 'users', uid), { region: s.region, language: s.language, updatedAt: serverTimestamp() }, { merge: true });
    },
  };
}
