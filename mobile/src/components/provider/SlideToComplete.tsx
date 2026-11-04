import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  PanResponder,
  Animated,
  ActivityIndicator,
  LayoutChangeEvent,
  Dimensions,
  TouchableOpacity,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors } from '../../theme/colors';

interface SlideToCompleteProps {
  onComplete: () => void | Promise<void>;
  loading?: boolean;
  completed?: boolean;
  label?: string;
  completedLabel?: string;
}

const THUMB_SIZE = 52;
const SLIDER_HEIGHT = 60;
const SCREEN_WIDTH = Dimensions.get('window').width;

export const SlideToComplete: React.FC<SlideToCompleteProps> = ({
  onComplete,
  loading = false,
  completed = false,
  label = 'Slide to Complete Service',
  completedLabel = 'Service Completed ✓',
}) => {
  // Default to a safe estimated width so maxSlide is immediately valid before onLayout
  const defaultTrackWidth = Math.max(260, SCREEN_WIDTH - 64);
  const [sliderWidth, setSliderWidth] = useState(defaultTrackWidth);
  const sliderWidthRef = useRef(defaultTrackWidth);
  const panX = useRef(new Animated.Value(0)).current;
  const isTriggered = useRef(false);
  const isDragging = useRef(false);

  const maxSlide = Math.max(80, sliderWidth - THUMB_SIZE - 8);
  const maxSlideRef = useRef(maxSlide);

  useEffect(() => {
    sliderWidthRef.current = sliderWidth;
    maxSlideRef.current = Math.max(80, sliderWidth - THUMB_SIZE - 8);
  }, [sliderWidth]);

  // Smooth completion trigger with sliding animation
  const triggerCompletion = (source: 'DRAG' | 'TAP') => {
    if (loading || completed || isTriggered.current) return;
    isTriggered.current = true;

    const targetX = maxSlideRef.current > 0 ? maxSlideRef.current : 220;

    Animated.timing(panX, {
      toValue: targetX,
      duration: source === 'TAP' ? 240 : 120,
      useNativeDriver: false,
    }).start(() => {
      onComplete();
    });
  };

  // Reset slider if loading finishes and not completed
  useEffect(() => {
    if (!loading && !completed) {
      isTriggered.current = false;
      Animated.spring(panX, {
        toValue: 0,
        tension: 50,
        friction: 7,
        useNativeDriver: false,
      }).start();
    }
  }, [loading, completed]);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !loading && !completed,
      onStartShouldSetPanResponderCapture: () => false,
      onMoveShouldSetPanResponder: (_, gestureState) =>
        !loading && !completed && (Math.abs(gestureState.dx) > 3 || Math.abs(gestureState.vx) > 0.1),
      onMoveShouldSetPanResponderCapture: (_, gestureState) =>
        !loading && !completed && Math.abs(gestureState.dx) > 6,
      onPanResponderTerminationRequest: () => false, // CRITICAL: Do NOT let ScrollView cancel the slide!
      onPanResponderGrant: () => {
        isDragging.current = true;
      },
      onPanResponderMove: (_, gestureState) => {
        if (loading || completed) return;
        const limit = maxSlideRef.current > 0 ? maxSlideRef.current : 220;
        const boundedX = Math.max(0, Math.min(gestureState.dx, limit));
        panX.setValue(boundedX);
      },
      onPanResponderRelease: (_, gestureState) => {
        isDragging.current = false;
        if (loading || completed) return;

        const limit = maxSlideRef.current > 0 ? maxSlideRef.current : 220;
        const threshold = limit * 0.45; // 45% drag threshold for effortless completion

        // 1. If dragged past threshold -> complete
        if (gestureState.dx >= threshold) {
          triggerCompletion('DRAG');
          return;
        }

        // 2. If user simply tapped/clicked without sliding -> tap-to-complete
        if (Math.abs(gestureState.dx) < 8 && Math.abs(gestureState.dy) < 8) {
          triggerCompletion('TAP');
          return;
        }

        // 3. Released early -> snap back to start
        Animated.spring(panX, {
          toValue: 0,
          tension: 50,
          friction: 7,
          useNativeDriver: false,
        }).start();
      },
      onPanResponderTerminate: () => {
        isDragging.current = false;
        Animated.spring(panX, {
          toValue: 0,
          tension: 50,
          friction: 7,
          useNativeDriver: false,
        }).start();
      },
    })
  ).current;

  const onLayout = (event: LayoutChangeEvent) => {
    const { width } = event.nativeEvent.layout;
    if (width > 50 && Math.abs(width - sliderWidthRef.current) > 2) {
      setSliderWidth(width);
      sliderWidthRef.current = width;
      maxSlideRef.current = Math.max(80, width - THUMB_SIZE - 8);
    }
  };

  const textOpacity = maxSlide > 0
    ? panX.interpolate({
        inputRange: [0, maxSlide * 0.5],
        outputRange: [1, 0.25],
        extrapolate: 'clamp',
      })
    : 1;

  return (
    <View style={styles.outerContainer}>
      <View style={styles.trackContainer} onLayout={onLayout}>
        {/* Background Track with Fill */}
        <Animated.View
          style={[
            styles.fillTrack,
            {
              width: maxSlide > 0
                ? panX.interpolate({
                    inputRange: [0, maxSlide],
                    outputRange: [THUMB_SIZE + 8, sliderWidth],
                    extrapolate: 'clamp',
                  })
                : THUMB_SIZE + 8,
            },
            completed && styles.fillCompleted,
          ]}
        />

        {/* Center Prompt Label with Tap Fallback */}
        <TouchableOpacity
          style={styles.textContainerTouchable}
          onPress={() => triggerCompletion('TAP')}
          disabled={loading || completed}
          activeOpacity={0.8}
        >
          <Animated.View style={[styles.textContainer, { opacity: textOpacity }]}>
            {loading ? (
              <View style={styles.row}>
                <ActivityIndicator size="small" color="#ffffff" style={{ marginRight: 8 }} />
                <Text style={styles.trackText}>Completing service...</Text>
              </View>
            ) : completed ? (
              <Text style={styles.trackText}>{completedLabel}</Text>
            ) : (
              <View style={styles.row}>
                <Text style={styles.trackText}>{label}</Text>
                <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.8)" />
                <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.4)" />
              </View>
            )}
          </Animated.View>
        </TouchableOpacity>

        {/* Draggable & Tappable Thumb */}
        {!completed && (
          <Animated.View
            style={[
              styles.thumb,
              {
                transform: [{ translateX: panX }],
              },
            ]}
            {...panResponder.panHandlers}
          >
            {loading ? (
              <ActivityIndicator size="small" color={Colors.primary} />
            ) : (
              <TouchableOpacity
                style={styles.thumbInnerBtn}
                onPress={() => triggerCompletion('TAP')}
                activeOpacity={0.85}
              >
                <Ionicons name="arrow-forward" size={24} color={Colors.primary} />
              </TouchableOpacity>
            )}
          </Animated.View>
        )}

        {completed && (
          <View style={[styles.thumb, styles.thumbCompleted]}>
            <Ionicons name="checkmark" size={26} color="#16a34a" />
          </View>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  outerContainer: {
    marginVertical: 10,
    width: '100%',
  },
  trackContainer: {
    height: SLIDER_HEIGHT,
    backgroundColor: '#0f172a',
    borderRadius: SLIDER_HEIGHT / 2,
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 1.5,
    borderColor: '#334155',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 5,
  },
  fillTrack: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: '#059669',
    borderRadius: SLIDER_HEIGHT / 2,
  },
  fillCompleted: {
    width: '100%',
    backgroundColor: '#16a34a',
  },
  textContainerTouchable: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'center',
    alignItems: 'center',
    paddingLeft: THUMB_SIZE + 10,
    paddingRight: 14,
  },
  textContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.3,
    marginRight: 4,
  },
  thumb: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_SIZE / 2,
    backgroundColor: '#ffffff',
    position: 'absolute',
    left: 4,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 4,
  },
  thumbInnerBtn: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbCompleted: {
    left: 'auto',
    right: 4,
    backgroundColor: '#ffffff',
  },
});
