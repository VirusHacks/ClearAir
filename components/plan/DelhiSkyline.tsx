/** Decorative Delhi skyline. Never encodes a reading or forecast. */
export function DelhiSkyline() {
  return (
    <svg className="ca-skyline" viewBox="0 0 480 180" aria-hidden="true">
      <defs>
        <linearGradient id="ca-horizon" x2="0" y2="1">
          <stop stopColor="var(--canvas)" />
          <stop offset=".65" stopColor="var(--sky)" />
          <stop offset="1" stopColor="var(--sun)" stopOpacity=".65" />
        </linearGradient>
        <radialGradient id="ca-light">
          <stop stopColor="var(--sun)" stopOpacity=".8" />
          <stop offset="1" stopColor="var(--sun)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="ca-fade">
          <stop stopColor="var(--canvas)" />
          <stop offset=".16" stopColor="var(--canvas)" stopOpacity="0" />
          <stop offset=".84" stopColor="var(--canvas)" stopOpacity="0" />
          <stop offset="1" stopColor="var(--canvas)" />
        </linearGradient>
        <g id="ca-tree">
          <path d="M-2 0v-22h4V0M-6-11q-12-1-10-9-4-5 3-9 2-7 9-6 6-6 12 1 9-1 9 8 7 6-1 11l-10 4z" />
        </g>
        <g id="ca-pavilion">
          <path d="M-12 0v-23h24V0m-26-24h28v-3h-28m3-2a11 11 0 0 1 22 0h-10v-18h-2v18" />
        </g>
      </defs>
      <path fill="url(#ca-horizon)" d="M0 0h480v180H0z" />
      <circle cx="327" cy="85" r="102" fill="url(#ca-light)" />
      <circle cx="327" cy="85" r="31" fill="var(--sun)" />
      <g fill="none" stroke="var(--ridge)" strokeWidth="1.7" strokeLinecap="round">
        <path d="M94 54q6 0 9 5 2-5 9-6m18-13q5-1 8 3 2-4 7-5m231 3q4-1 7 3 1-3 6-4" />
      </g>
      <g fill="var(--ridge)" opacity=".52">
        <path d="M0 121h36V92h24v22h5V87h13v24h23v-9h28v15h12v-7h42v19h124v-17h47V96h27v14h12V91h34v22h53v65H0z" />
        <use href="#ca-pavilion" transform="translate(163 126) scale(.95)" />
        <use href="#ca-pavilion" transform="translate(361 131) scale(.85)" />
      </g>
      <g fill="var(--ridge)">
        <path
          fillRule="evenodd"
          d="M201 157v-9h5V99h3V80h-4v-6h7V58h9v-6h39v6h9v16h7v6h-4v19h3v49h5v9zm26 0v-45a13.5 13.5 0 0 1 27 0v45z"
        />
        <path d="M210 82h61M215 65h51M207 100h16m35 0h16m-66 38h16m33 0h17" stroke="var(--sun)" opacity=".48" strokeWidth="2" />
        <path d="M215 105h5v28h-5zm46 0h5v28h-5z" fill="var(--canvas)" opacity=".45" />
        {Array.from({ length: 22 }, (_, i) => (
          <use
            key={i}
            href="#ca-tree"
            transform={`translate(${i * 18 + (i > 10 ? 100 : 0)} 155) scale(${0.7 + ((i * 7) % 9) / 14})`}
          />
        ))}
      </g>
      <path fill="var(--canvas)" d="M0 143q120-10 215 8h51q95-16 214-10v39H0z" />
      <path d="M225 153l-76 27h181l-74-27" fill="var(--sky)" opacity=".5" />
      <g fill="var(--canvas)">
        {[74, 132, 177, 304, 348, 408].map((x, i) => (
          <g key={x} transform={`translate(${x} 157) scale(${1.2 - Math.min(i, 5 - i) * 0.29})`}>
            <path d="M-1.2 0v-54h2.4V0m-3-54-5-8h14l-5 8z" />
            <circle cy="-58" r="3.4" fill="var(--sun)" />
          </g>
        ))}
      </g>
      <path d="M0 0h480v180H0z" fill="url(#ca-fade)" />
    </svg>
  );
}
