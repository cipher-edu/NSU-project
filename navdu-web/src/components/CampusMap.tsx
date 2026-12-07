"use client";

import { useState } from "react";
import { useI18n } from "@/components/I18n";

const POINT = "65.383970%2C40.085284";
const LINK = "https://yandex.uz/maps/-/CXwVe20I";

/**
 * Interaktiv Yandex xarita. Sahifani aylantirishga xalaqit bermasligi uchun
 * xarita bosilgandan keyingina boshqariladi, kursor chiqqanda yana qulflanadi.
 */
export function CampusMap() {
  const { lang, t } = useI18n();
  const [on, setOn] = useState(false);
  return (
    <figure className="cmap">
      <div className={`cmap__frame${on ? " is-on" : ""}`} onMouseLeave={() => setOn(false)} data-lenis-prevent={on || undefined}>
        <iframe
          src={`https://yandex.uz/map-widget/v1/?ll=${POINT}&z=16&pt=${POINT}%2Cpm2rdm&lang=${{ uz: "uz_UZ", ru: "ru_RU", en: "en_US" }[lang]}`}
          title={t["map.title"]}
          loading="lazy"
          allowFullScreen
        />
        <p className="cmap__name">
          <img src="/nsu/logo.png" alt="" width={28} height={27} />
          <b>{t["site.name"]}</b>
        </p>
        {!on && (
          <button type="button" className="cmap__lock" onClick={() => setOn(true)}>
            <span>{t["map.activate"]}</span>
          </button>
        )}
      </div>
      <figcaption>
        <span>{t["site.address"]}</span>
        <a href={LINK} target="_blank" rel="noopener">
          {t["map.open"]} ↗
        </a>
      </figcaption>
    </figure>
  );
}
