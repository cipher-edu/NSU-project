// Lug'at matnidagi <em> va <br> teglarini React elementlariga aylantiradi.
export function rich(s: string): React.ReactNode[] {
  return s.split(/(<em>[\s\S]*?<\/em>|<br\s*\/?>)/).map((part, i) => {
    if (part.startsWith("<em>")) return <em key={i}>{part.slice(4, -5)}</em>;
    if (part.startsWith("<br")) return <br key={i} />;
    return part;
  });
}
