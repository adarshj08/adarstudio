export function MonitorFinish() {
  return <svg className="monitor-filter-definitions" width="0" height="0" aria-hidden="true" focusable="false">
    <defs><filter id="monitor-glass-bulge" x="0%" y="0%" width="100%" height="100%" colorInterpolationFilters="sRGB">
      <feImage href="/workspace/crt-barrel-map.png" x="0" y="0" width="100%" height="100%" preserveAspectRatio="none" result="curvature" />
      <feDisplacementMap in="SourceGraphic" in2="curvature" scale="20" xChannelSelector="R" yChannelSelector="G" />
    </filter></defs>
  </svg>;
}
