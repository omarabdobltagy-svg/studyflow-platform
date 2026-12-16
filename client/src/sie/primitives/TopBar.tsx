import React from "react";
import { Menu, Moon, Sun } from "lucide-react";
import { Link } from "wouter";
import { AR } from "../copy/ar";
import { useSieTheme } from "../design/theme";
import { IconButton } from "./IconButton";
import { Pill } from "./Pill";
import styles from "./TopBar.module.css";

export interface TopBarTab {
  href: string;
  label: string;
  active: boolean;
}

export interface TopBarProps {
  title: string;
  isSeed?: boolean;
  desktopTabs?: TopBarTab[];
  moreActive?: boolean;
  onMoreClick?: () => void;
}

export function TopBar({
  title,
  isSeed = false,
  desktopTabs = [],
  moreActive = false,
  onMoreClick,
}: TopBarProps) {
  const { theme, toggleTheme } = useSieTheme();
  const markSrc = theme === "dark" ? "/brand/mark-dark.webp" : "/brand/mark-light.webp";

  return (
    <header className={styles.bar}>
      <div className={styles.startGroup}>
        <div className={styles.logoSlot} data-logo-mark="true">
          <img
            src={markSrc}
            alt={AR.brand.logoAlt}
            className={styles.logoImg}
            width={32}
            height={36}
          />
        </div>
        <h1 className={`t-h3 ${styles.title}`}>{title}</h1>
        {isSeed && <Pill>{AR.brand.seedTag}</Pill>}
      </div>

      {desktopTabs.length > 0 && (
        <nav className={styles.tabs} aria-label={AR.nav.navLabelDesktop}>
          {desktopTabs.map((tab) => (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={tab.active ? "page" : undefined}
              className={[styles.tabLink, tab.active ? styles.tabActive : ""].filter(Boolean).join(" ")}
            >
              {tab.label}
            </Link>
          ))}
          <button
            type="button"
            onClick={onMoreClick}
            aria-haspopup="dialog"
            aria-current={moreActive ? "page" : undefined}
            className={[styles.moreButton, moreActive ? styles.tabActive : ""].filter(Boolean).join(" ")}
          >
            <Menu size={17} strokeWidth={1.7} />
            <span>{AR.nav.more}</span>
          </button>
        </nav>
      )}

      <div className={styles.endGroup}>
        <IconButton
          aria-label={theme === "dark" ? AR.nav.themeToLight : AR.nav.themeToDark}
          onClick={toggleTheme}
        >
          {theme === "dark" ? <Sun size={20} strokeWidth={1.7} /> : <Moon size={20} strokeWidth={1.7} />}
        </IconButton>
      </div>
    </header>
  );
}