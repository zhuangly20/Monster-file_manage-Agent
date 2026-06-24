// 小小怪头像 - 自定义 SVG，主色调与项目蓝保持一致
// size 控制宽高；color 用于描边/前景，bgColor 默认透明（外层容器若已有圆形背景，传 'currentColor' 即可）。

type Props = {
  size?: number;
  className?: string;
};

export function MonsterIcon({ size = 24, className }: Props) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="小小怪"
    >
      {/* 两只角 */}
      <path
        d="M9 7 L7.5 3.5 L11 5 Z"
        fill="currentColor"
        opacity="0.95"
      />
      <path
        d="M23 7 L24.5 3.5 L21 5 Z"
        fill="currentColor"
        opacity="0.95"
      />
      {/* 身体（圆角方块，略胖） */}
      <rect
        x="5"
        y="7"
        width="22"
        height="20"
        rx="9"
        fill="currentColor"
      />
      {/* 眼白 */}
      <circle cx="12" cy="15" r="3.2" fill="#ffffff" />
      <circle cx="20" cy="15" r="3.2" fill="#ffffff" />
      {/* 瞳孔 */}
      <circle cx="12.8" cy="15.4" r="1.4" fill="#1e293b" />
      <circle cx="20.8" cy="15.4" r="1.4" fill="#1e293b" />
      {/* 嘴：弯弯的微笑 */}
      <path
        d="M12 21 Q16 24 20 21"
        stroke="#ffffff"
        strokeWidth="1.6"
        strokeLinecap="round"
        fill="none"
      />
      {/* 小尖牙 */}
      <path
        d="M14.2 22 L14.8 23.4 L15.4 22 Z"
        fill="#ffffff"
      />
      <path
        d="M16.6 22 L17.2 23.4 L17.8 22 Z"
        fill="#ffffff"
      />
    </svg>
  );
}
