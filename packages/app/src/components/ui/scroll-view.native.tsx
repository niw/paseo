import { forwardRef, type ReactElement, type Ref } from "react";
import {
  ScrollView as NativeScrollView,
  FlatList as NativeFlatList,
  type ScrollViewProps,
  type FlatListProps,
} from "react-native";
import { BottomSheetScrollView, BottomSheetFlatList } from "@gorhom/bottom-sheet";
import { useScrollBleedStyles } from "@/components/padded-side-insets";
import { GestureDetector } from "react-native-gesture-handler";
import { usePanelAwareHorizontalScrollGesture } from "@/mobile-panels/gestures";
import {
  useAttachSheetContentDrag,
  useIsInsideBottomSheet,
  useSheetScrollMetricsProps,
} from "./bottom-sheet-scope";
import { withContentDrag } from "./content-drag";

// Gorhom forwards to the RN FlatList and ScrollView instances. Its published ref types disagree
// about getScrollResponder; keep that type discrepancy at this boundary.
const SheetScroll = BottomSheetScrollView as unknown as typeof NativeScrollView;
const SheetFlatList = BottomSheetFlatList as unknown as typeof NativeFlatList;

/** The presentation owns gesture integration; callers keep the React Native API. */
export const ScrollView = forwardRef<NativeScrollView, ScrollViewProps>(
  function ScrollView(props, ref) {
    const inSheet = useIsInsideBottomSheet();
    const metricsProps = useSheetScrollMetricsProps(
      inSheet && !props.horizontal,
      props.onLayout,
      props.onContentSizeChange,
      props.style,
    );
    if (props.horizontal) {
      return (
        <HorizontalScrollGesture>
          <NativeScrollView {...props} ref={ref} />
        </HorizontalScrollGesture>
      );
    }
    if (inSheet) return <SheetScrollView {...props} {...metricsProps} ref={ref} />;
    return <PageScrollView {...props} ref={ref} />;
  },
);

/** Sideways scrolling looks the same in a sheet and on a page: the scroller keeps its touches. */
function HorizontalScrollGesture({ children }: { children: ReactElement }) {
  const gesture = usePanelAwareHorizontalScrollGesture();
  return <GestureDetector gesture={gesture}>{children}</GestureDetector>;
}

const PageScrollView = withContentDrag<ScrollViewProps, NativeScrollView>(NativeScrollView);

const DraggableSheetScrollView = withContentDrag<ScrollViewProps, NativeScrollView>(
  SheetScroll,
  useAttachSheetContentDrag,
);

// In a sheet the scroller reaches the sheet's edges and keeps its content inside the side
// insets, so rules in it can run edge to edge.
const SheetScrollView = forwardRef<NativeScrollView, ScrollViewProps>(
  function SheetScrollView(props, ref) {
    const bleed = useScrollBleedStyles();
    return (
      <DraggableSheetScrollView
        {...props}
        ref={ref}
        style={[props.style, bleed.style]}
        contentContainerStyle={[props.contentContainerStyle, bleed.contentContainerStyle]}
      />
    );
  },
);

function PresentationFlatList<Item>(props: FlatListProps<Item>, ref: Ref<NativeFlatList<Item>>) {
  const inSheet = useIsInsideBottomSheet();
  const metricsProps = useSheetScrollMetricsProps(
    inSheet && !props.horizontal,
    props.onLayout,
    props.onContentSizeChange,
    props.style,
  );
  const bleed = useScrollBleedStyles();
  if (props.horizontal) {
    return (
      <HorizontalScrollGesture>
        <NativeFlatList {...props} ref={ref} />
      </HorizontalScrollGesture>
    );
  }
  if (inSheet) {
    return (
      <SheetFlatList
        {...props}
        {...metricsProps}
        ref={ref}
        style={[props.style, bleed.style]}
        contentContainerStyle={[props.contentContainerStyle, bleed.contentContainerStyle]}
      />
    );
  }
  return <NativeFlatList {...props} ref={ref} />;
}

// forwardRef erases the item generic. Both implementations expose the RN list methods.
export const FlatList = forwardRef(PresentationFlatList) as <Item>(
  props: FlatListProps<Item> & { ref?: Ref<NativeFlatList<Item>> },
) => ReactElement;
