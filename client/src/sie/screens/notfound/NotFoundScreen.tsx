import React from "react";
import { useLocation } from "wouter";
import styles from "./NotFoundScreen.module.css";

/**
 * A path that does not exist is a page, not the home screen.
 *
 * The router used to fall back to المحور for every unknown address, so a wrong
 * link looked like a working page and nothing could tell a stale address from a
 * real one. This says what happened, keeps the shell, and offers the way back.
 */
export default function NotFoundScreen() {
  const [location, setLocation] = useLocation();
  return (
    <div className={styles.screen}>
      <p className={styles.code} aria-hidden="true">
        404
      </p>
      <h1 className={styles.title}>الصفحة مش موجودة</h1>
      <p className={styles.line}>
        العنوان اللي فتحته مش من صفحات محور. يمكن اللينك قديم أو فيه غلطة في الكتابة.
      </p>
      <p className={styles.path} dir="ltr">
        {location}
      </p>
      <button type="button" className={styles.back} onClick={() => setLocation("/")}>
        ارجع للمحور
      </button>
    </div>
  );
}
