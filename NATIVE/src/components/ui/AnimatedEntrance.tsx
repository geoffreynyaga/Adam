import { Animated, ViewStyle } from 'react-native';
import React, { useEffect, useRef } from 'react';

interface AnimatedEntranceProps {
  children: React.ReactNode;
  delay?: number;
  style?: ViewStyle;
  from?: 'bottom' | 'top' | 'fade';
}

export function AnimatedEntrance({
  children,
  delay = 0,
  style,
  from = 'bottom',
}: AnimatedEntranceProps) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(from === 'bottom' ? 16 : from === 'top' ? -16 : 0)).current;

  useEffect(() => {
    const animation = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 400,
        delay,
        useNativeDriver: true,
      }),
      Animated.spring(translateY, {
        toValue: 0,
        delay,
        useNativeDriver: true,
        speed: 12,
        bounciness: 1,
      }),
    ]);

    animation.start();
    return () => animation.stop();
  }, []);

  return (
    <Animated.View style={[style, { opacity, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
}
