import { useState } from 'react';
import { Animated } from 'react-native';

/**
 * An `Animated.Value` created once per component.
 *
 * React Native's own `useAnimatedValue` is not implemented by
 * react-native-web, so importing it crashes the web build. A lazy `useState`
 * initializer gives the same "create once" semantics without reading a ref
 * during render (which the React Compiler rules reject).
 */
export function useAnimatedValue(initialValue: number): Animated.Value {
  const [value] = useState(() => new Animated.Value(initialValue));
  return value;
}
