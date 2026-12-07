import { useState } from "react";
import { fmtCount } from "../../utils/format";

export default function CountDisplay({ value, label = "Aniq son" }) {
  const [exact, setExact] = useState(false);
  const available = value !== null && value !== undefined && Number.isFinite(Number(value));
  const exactValue = available ? new Intl.NumberFormat("uz-UZ").format(Number(value)) : "Yashirilgan";

  return (
    <button
      type="button"
      className="count-display"
      onClick={(event) => {
        event.stopPropagation();
        if (available) setExact((shown) => !shown);
      }}
      title={available ? `${exactValue} — aniq sonni ko'rsatish/yashirish` : `${label}: YouTube ko'rsatmaydi`}
      aria-label={available ? `${label}: ${exact ? exactValue : fmtCount(value)}. Aniq sonni almashtirish` : `${label}: YouTube ko'rsatmaydi`}
      aria-expanded={available ? exact : undefined}
      disabled={!available}
    >
      {available ? (exact ? exactValue : fmtCount(value)) : "Yashirilgan"}
    </button>
  );
}
