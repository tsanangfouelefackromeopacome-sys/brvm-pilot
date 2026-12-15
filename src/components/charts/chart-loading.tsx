/** Emplacement du graphique pendant le chargement de son code (taille fixe : la page ne bouge pas). */
export function ChartLoading() {
  return <div className="size-full rounded-lg bg-muted/40 motion-safe:animate-pulse" aria-hidden />;
}
