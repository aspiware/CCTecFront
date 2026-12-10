import { Color, ImageSource, Screen, isIOS } from '@nativescript/core';

const TITLE_SIZE = 13;
const MEASUREMENT_SIZE = 11;
const LABEL_BACKGROUND = '#1C1C1E';
const CORNER_RADIUS = 8;
const PIN_HEIGHT = 14;
const PIN_HALF_WIDTH = 8;

function markerSize(titleWidth: number, measurementWidth: number, hasMeasurement: boolean) {
  const width = Math.ceil(Math.max(titleWidth, measurementWidth)) + 16;
  const labelHeight = hasMeasurement ? 37 : 24;
  return { width, labelHeight, height: labelHeight + PIN_HEIGHT };
}

export function createDropMarkerIcon(title: string, measurement: string, color: string): ImageSource {
  return isIOS ? drawIosMarker(title, measurement, color) : drawAndroidMarker(title, measurement, color);
}

function drawIosMarker(title: string, measurement: string, color: string): ImageSource {
  const titleText = NSString.stringWithString(title);
  const measurementText = NSString.stringWithString(measurement);
  const titleAttributes = NSDictionary.dictionaryWithObjectsForKeys<string, any>(
    [UIFont.boldSystemFontOfSize(TITLE_SIZE), UIColor.whiteColor],
    [NSFontAttributeName, NSForegroundColorAttributeName]
  );
  const measurementAttributes = NSDictionary.dictionaryWithObjectsForKeys<string, any>(
    [UIFont.systemFontOfSize(MEASUREMENT_SIZE), UIColor.whiteColor],
    [NSFontAttributeName, NSForegroundColorAttributeName]
  );
  const titleWidth = titleText.sizeWithAttributes(titleAttributes).width;
  const measurementWidth = measurementText.sizeWithAttributes(measurementAttributes).width;
  const { width, labelHeight, height } = markerSize(titleWidth, measurementWidth, !!measurement);
  const center = width / 2;

  UIGraphicsBeginImageContextWithOptions(CGSizeMake(width, height), false, 0);
  try {
    new Color(LABEL_BACKGROUND).ios.setFill();
    UIBezierPath.bezierPathWithRoundedRectCornerRadius(CGRectMake(0, 0, width, labelHeight), CORNER_RADIUS).fill();

    new Color(color).ios.setFill();
    const pin = UIBezierPath.bezierPath();
    pin.moveToPoint(CGPointMake(center - PIN_HALF_WIDTH, labelHeight - 1));
    pin.addLineToPoint(CGPointMake(center + PIN_HALF_WIDTH, labelHeight - 1));
    pin.addLineToPoint(CGPointMake(center, height));
    pin.closePath();
    pin.fill();

    titleText.drawAtPointWithAttributes(CGPointMake(center - titleWidth / 2, 4), titleAttributes);
    if (measurement) {
      measurementText.drawAtPointWithAttributes(
        CGPointMake(center - measurementWidth / 2, 20),
        measurementAttributes
      );
    }
    return new ImageSource(UIGraphicsGetImageFromCurrentImageContext());
  } finally {
    UIGraphicsEndImageContext();
  }
}

function drawAndroidMarker(title: string, measurement: string, color: string): ImageSource {
  const { Bitmap, Canvas, Paint, Path, Typeface } = android.graphics;
  const paint = new Paint(Paint.ANTI_ALIAS_FLAG);
  paint.setTypeface(Typeface.DEFAULT_BOLD);
  paint.setTextSize(TITLE_SIZE);
  const titleWidth = paint.measureText(title);
  paint.setTypeface(Typeface.DEFAULT);
  paint.setTextSize(MEASUREMENT_SIZE);
  const { width, labelHeight, height } = markerSize(titleWidth, paint.measureText(measurement), !!measurement);
  const center = width / 2;
  const scale = Screen.mainScreen.scale;
  const bitmap = Bitmap.createBitmap(Math.ceil(width * scale), Math.ceil(height * scale), Bitmap.Config.ARGB_8888);
  const canvas = new Canvas(bitmap);
  canvas.scale(scale, scale);

  paint.setColor(new Color(LABEL_BACKGROUND).android);
  canvas.drawRoundRect(0, 0, width, labelHeight, CORNER_RADIUS, CORNER_RADIUS, paint);
  paint.setColor(new Color(color).android);
  const pin = new Path();
  pin.moveTo(center - PIN_HALF_WIDTH, labelHeight - 1);
  pin.lineTo(center + PIN_HALF_WIDTH, labelHeight - 1);
  pin.lineTo(center, height);
  pin.close();
  canvas.drawPath(pin, paint);

  paint.setColor(android.graphics.Color.WHITE);
  paint.setTextAlign(Paint.Align.CENTER);
  paint.setTypeface(Typeface.DEFAULT_BOLD);
  paint.setTextSize(TITLE_SIZE);
  canvas.drawText(title, center, 4 - paint.ascent(), paint);
  if (measurement) {
    paint.setTypeface(Typeface.DEFAULT);
    paint.setTextSize(MEASUREMENT_SIZE);
    canvas.drawText(measurement, center, 20 - paint.ascent(), paint);
  }
  return new ImageSource(bitmap);
}
