import styles from './BookStepsFallback.module.css';

export function BookStepsFallback({ reasonLabel }) {
  return (
    <div className={styles.wrapper} role="img" aria-label="Illustration of an open book with rising steps">
      <svg
        viewBox="0 0 420 320"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={styles.svg}
      >
        {/* Soft stage shadow */}
        <ellipse cx="210" cy="268" rx="145" ry="18" fill="#D9E2EC" opacity="0.65" />

        {/* Hardcover base */}
        <path
          d="M54 212L198 232L210 242L222 232L366 212V228L222 250L210 258L198 250L54 228V212Z"
          fill="#0F4C5C"
        />

        {/* Left pages */}
        <path
          d="M66 198C110 186 158 190 206 214V234C158 214 110 210 66 218V198Z"
          fill="#FFFFFF"
          stroke="#BCCCDC"
          strokeWidth="1.5"
        />
        <path
          d="M72 186C114 174 160 179 206 204V214C160 190 114 186 72 198V186Z"
          fill="#EEF3F7"
          stroke="#D9E2EC"
          strokeWidth="1.2"
        />

        {/* Right pages */}
        <path
          d="M354 198C310 186 262 190 214 214V234C262 214 310 210 354 218V198Z"
          fill="#FFFFFF"
          stroke="#BCCCDC"
          strokeWidth="1.5"
        />
        <path
          d="M348 186C306 174 260 179 214 204V214C260 190 306 186 348 198V186Z"
          fill="#EEF3F7"
          stroke="#D9E2EC"
          strokeWidth="1.2"
        />

        {/* Spine crease */}
        <line x1="210" y1="204" x2="210" y2="246" stroke="#0B3A47" strokeWidth="3" strokeLinecap="round" />

        {/* Step 1 - Teal */}
        <rect x="132" y="152" width="54" height="22" rx="5" fill="#0F4C5C" />
        <rect x="132" y="152" width="54" height="6" rx="3" fill="#18687D" />

        {/* Step 2 - Marigold */}
        <rect x="182" y="118" width="58" height="22" rx="5" fill="#F2A900" />
        <rect x="182" y="118" width="58" height="6" rx="3" fill="#FFC133" />

        {/* Step 3 - Coral */}
        <rect x="234" y="82" width="62" height="22" rx="5" fill="#E4572E" />
        <rect x="234" y="82" width="62" height="6" rx="3" fill="#F07854" />

        {/* Milestone Diamond */}
        <path
          d="M265 42L277 54L265 66L253 54L265 42Z"
          fill="#F2A900"
          stroke="#0F4C5C"
          strokeWidth="2.5"
        />
      </svg>
      {reasonLabel && <span className={styles.caption}>{reasonLabel}</span>}
    </div>
  );
}
