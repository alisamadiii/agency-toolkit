/** The app's line icons: 24 grid, 1.75 stroke, drawn at 16. Never for clients: they show their own logo or nothing. */
const PATHS = {
  "atlas": "<path d=\"M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z\"></path><circle cx=\"12\" cy=\"10\" r=\"2.300\"></circle>",
  "check": "<path d=\"m5 12.500 4.500 4.500L19 7.500\"></path>",
  "chev": "<path d=\"m6 9 6 6 6-6\"></path>",
  "copy": "<rect x=\"8.500\" y=\"8.500\" width=\"11\" height=\"11\" rx=\"2\"></rect><path d=\"M15.500 8.500V6.500a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2\"></path>",
  "dashboard": "<rect x=\"3.5\" y=\"3.5\" width=\"7\" height=\"7\" rx=\"1.5\"></rect><rect x=\"13.5\" y=\"3.5\" width=\"7\" height=\"7\" rx=\"1.5\"></rect><rect x=\"3.5\" y=\"13.5\" width=\"7\" height=\"7\" rx=\"1.5\"></rect><rect x=\"13.5\" y=\"13.5\" width=\"7\" height=\"7\" rx=\"1.5\"></rect>",
  "drafts": "<path d=\"M14 3.5H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8.5z\"></path><path d=\"M14 3.5v5h5M9 13h6M9 16.5h4\"></path>",
  "ext": "<path d=\"M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4\"></path>",
  "fixer": "<path d=\"M14.800 4.300a4.700 4.700 0 0 0-4.400 6.200l-6 6a2 2 0 0 0 2.900 2.900l6-6a4.700 4.700 0 0 0 6.200-4.400l-2.800 2.800-2.700-.9-.9-2.700z\"></path>",
  "google": "<path d=\"M20 12.200c0-.6-.1-1.200-.2-1.700H12v3.300h4.500a3.900 3.900 0 0 1-1.700 2.500v2h2.700c1.600-1.500 2.500-3.600 2.500-6.100z\"></path><path d=\"M12 20.500c2.300 0 4.200-.8 5.500-2.100l-2.700-2c-.7.500-1.700.8-2.800.8-2.200 0-4-1.500-4.700-3.400H4.500v2.100A8.500 8.500 0 0 0 12 20.500z\"></path><path d=\"M7.300 13.800A5 5 0 0 1 7 12c0-.6.100-1.200.3-1.800V8.100H4.500a8.500 8.500 0 0 0 0 7.800z\"></path><path d=\"M12 6.800c1.200 0 2.300.4 3.200 1.300l2.400-2.400A8.300 8.300 0 0 0 12 3.500a8.500 8.500 0 0 0-7.500 4.600l2.800 2.100C8 8.300 9.800 6.800 12 6.800z\"></path>",
  "local": "<path d=\"m3.500 6.500 1.500 1.500 3-3M3.500 12.500l1.500 1.500 3-3M3.500 18.500l1.500 1.500 3-3M12 7h8.500M12 13h8.500M12 19h8.500\"></path>",
  "moon": "<path d=\"M20 14.500A8 8 0 1 1 9.500 4a6.500 6.500 0 0 0 10.500 10.500z\"></path>",
  "penny": "<path d=\"M14.500 5.500l4 4L9 19H5v-4z\"></path><path d=\"m12.500 7.500 4 4\"></path>",
  "plus": "<path d=\"M12 5v14M5 12h14\"></path>",
  "pulse": "<path d=\"M3.5 12.5h4l2.5-6.5 4 12 2.5-5.5h4\"></path>",
  "scout": "<circle cx=\"11\" cy=\"11\" r=\"6.5\"></circle><path d=\"m20 20-4.2-4.2\"></path>",
  "settings": "<path d=\"M4 7h9M17 7h3M4 17h3M11 17h9\"></path><circle cx=\"15\" cy=\"7\" r=\"2\"></circle><circle cx=\"9\" cy=\"17\" r=\"2\"></circle>",
  "sun": "<circle cx=\"12\" cy=\"12\" r=\"4\"></circle><path d=\"M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400\"></path>",
  "sunny": "<rect x=\"3.5\" y=\"4\" width=\"17\" height=\"16\" rx=\"2\"></rect><path d=\"M3.5 9.5h17M9.5 9.5V20\"></path>",
  "log": "<path d=\"M3.500 12a8.500 8.500 0 1 0 2.500-6\"></path><path d=\"M3.500 4.500V9h4.500\"></path><path d=\"M12 8v4.500l3 2\"></path>",
  "alert": "<path d=\"M10.300 4.300 3 17.500A2 2 0 0 0 4.700 20.500h14.600a2 2 0 0 0 1.700-3L13.700 4.300a2 2 0 0 0-3.400 0z\"></path><path d=\"M12 9.500v4M12 17h.01\"></path>",
  "user": "<circle cx=\"12\" cy=\"8\" r=\"3.800\"></circle><path d=\"M4.500 20c1-3.800 4-5.500 7.500-5.500s6.500 1.700 7.500 5.500\"></path>",
  "biz": "<rect x=\"3.5\" y=\"7.5\" width=\"17\" height=\"12\" rx=\"2\"></rect><path d=\"M9 7.5V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v1.5M3.5 13h17\"></path>",
  "spark": "<path d=\"M11 3.5l1.9 4.6 4.6 1.9-4.6 1.9L11 16.5l-1.9-4.6L4.5 10l4.6-1.9z\"></path><path d=\"M18 14.5l.8 1.7 1.7.8-1.7.8-.8 1.7-.8-1.7-1.7-.8 1.7-.8z\"></path>",
  "x": "<path d=\"M6.5 6.5l11 11M17.5 6.5l-11 11\"></path>",
  "web": "<circle cx=\"12\" cy=\"12\" r=\"8.5\"></circle><path d=\"M3.5 12h17M12 3.5c2.3 2.4 3.4 5.2 3.4 8.5s-1.1 6.1-3.4 8.5c-2.3-2.4-3.4-5.2-3.4-8.5S9.7 5.9 12 3.5z\"></path>",
  "links": "<path d=\"M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1\"></path><path d=\"M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1\"></path>",
  "pages": "<path d=\"M14 3.5H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8.5z\"></path><path d=\"M14 3.5v5h5M9 13h6M9 16.5h4\"></path>"
} as const;
export type IconName = keyof typeof PATHS;
/** sunny, scout, pulse, atlas, local, penny and fixer are the team's tabs: Overview, Searches, Visitors, Rankings, Local SEO, Writing, Website. */
export function Icon({ name, size = 16, label }: { name: IconName; size?: number; label?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className="icon" style={{ width: size, height: size }}
      role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}
      dangerouslySetInnerHTML={{ __html: PATHS[name] }} />
  );
}
