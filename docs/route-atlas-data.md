# Aryanzz route illustration map
The land background in `public/ary-native-route-motion.js` derives from Natural Earth's public-domain 1:110m land GeoJSON, release **v5.1.2**:
https://github.com/nvkelso/natural-earth-vector/blob/v5.1.2/geojson/ne_110m_land.geojson
Source SHA-256: `9e0729ee253ca7d7a5c4ae9395fb1902264c5377c52e224d13dd85010e2835d9`.
Natural Earth terms: https://www.naturalearthdata.com/about/terms-of-use/
Only exterior land rings are included. Coordinates are rounded to 0.01°, duplicate vertices removed, and very small rings omitted. Each ring stores bounds before vertices to skip off-screen drawing. Rendering and recording are entirely local. The line is a stylized route, not a flight path or navigational map; the displayed kilometers are the approximate great-circle distance between city coordinates.
