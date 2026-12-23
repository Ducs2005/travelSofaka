import React from 'react';
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Path,
  Rect,
  Stop,
} from 'react-native-svg';

export interface AppLogoProps {
  size?: number;
  variant?: 'filled' | 'outline';
}

/**
 * Logo TravelSofaka: kết hợp biểu tượng bản đồ gấp / ghim vị trí hành trình
 * cùng máy bay cất cánh trên nền xanh ngọc (Teal) và điểm nhấn san hô (Coral).
 */
export const AppLogo: React.FC<AppLogoProps> = ({
  size = 44,
  variant = 'filled',
}) => {
  if (variant === 'outline') {
    return (
      <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
        <Rect
          x={4}
          y={4}
          width={56}
          height={56}
          rx={18}
          stroke="#0D9488"
          strokeWidth={2.5}
        />
        {/* Đường bay đứt nét */}
        <Path
          d="M17 44C21 34 30 28 43 22"
          stroke="#0D9488"
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeDasharray="3.5 4"
        />
        {/* Điểm xuất phát trên bản đồ */}
        <Circle cx={17} cy={44} r={3.5} stroke="#0D9488" strokeWidth={2.2} />
        {/* Máy bay cất cánh */}
        <Path
          d="M47.5 16.5L26 26.5L33.5 30L37 37.5L47.5 16.5Z"
          stroke="#0D9488"
          strokeWidth={2.2}
          strokeLinejoin="round"
        />
      </Svg>
    );
  }

  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
      <Defs>
        <LinearGradient id="sofakaLogoBg" x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor="#14B8A6" />
          <Stop offset="1" stopColor="#0F766E" />
        </LinearGradient>
      </Defs>

      {/* Nền bo góc hiện đại */}
      <Rect x={2} y={2} width={60} height={60} rx={18} fill="url(#sofakaLogoBg)" />

      {/* Nét bản đồ du lịch gấp mảnh */}
      <Path
        d="M14 46L23 41L33 46L44 40L50 43"
        stroke="rgba(255,255,255,0.32)"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Đường bay cong đứt nét */}
      <Path
        d="M17 41C21 31 29 26 40 22"
        stroke="#FFFFFF"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeDasharray="3 4"
        opacity={0.9}
      />

      {/* Ghim điểm đến màu san hô nổi bật */}
      <Circle cx={17} cy={41} r={4.2} fill="#FF6B6B" stroke="#FFFFFF" strokeWidth={1.8} />

      {/* Máy bay giấy / phản lực hướng lên trên */}
      <Path
        d="M49 15L25.5 25.5L33.8 29.5L37.8 38L49 15Z"
        fill="#FFFFFF"
        stroke="#FFFFFF"
        strokeWidth={1.4}
        strokeLinejoin="round"
      />
      <Path
        d="M33.8 29.5L49 15"
        stroke="#0F766E"
        strokeWidth={1.4}
        strokeLinecap="round"
      />
    </Svg>
  );
};
