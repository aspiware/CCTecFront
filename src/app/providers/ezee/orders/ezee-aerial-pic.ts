import { knownFolders, path, Utils, View } from '@nativescript/core';

export function aerialPicPath(orderNumber: string): string {
  const folder = knownFolders.temp().getFolder('ezee-aerial-pics');
  return path.join(folder.path, `aerial-${encodeURIComponent(orderNumber)}.png`);
}

export async function captureAerialPic(orderNumber: string, mapView: View): Promise<string> {
  const destination = aerialPicPath(orderNumber);
  if (__IOS__) {
    const view = mapView.ios as UIView;
    const { width, height } = view.bounds.size;
    if (!view.window || width <= 0 || height <= 0) {
      throw new Error('The map is not visible.');
    }

    UIGraphicsBeginImageContextWithOptions(CGSizeMake(width, height), true, 0);
    try {
      const drawn = view.drawViewHierarchyInRectAfterScreenUpdates(CGRectMake(0, 0, width, height), true);
      const image = drawn && UIGraphicsGetImageFromCurrentImageContext();
      if (!image || !UIImagePNGRepresentation(image)?.writeToFileAtomically(destination, true)) {
        throw new Error('Unable to save the map screenshot.');
      }
    } finally {
      UIGraphicsEndImageContext();
    }
  } else {
    await saveAndroidScreenshot(mapView, destination);
  }
  return destination;
}

async function saveAndroidScreenshot(mapView: View, destination: string): Promise<void> {
  const view = mapView.android as android.view.View;
  const width = view.getWidth();
  const height = view.getHeight();
  if (!view.isAttachedToWindow() || width <= 0 || height <= 0) {
    throw new Error('The map is not visible.');
  }

  const bitmap = android.graphics.Bitmap.createBitmap(width, height, android.graphics.Bitmap.Config.ARGB_8888);
  const canvas = new android.graphics.Canvas(bitmap);
  const window = Utils.SDK_VERSION >= 26 ? getMapWindow(mapView) : undefined;
  try {
    if (window) {
      const origin = Array.create('int', 2);
      view.getLocationInWindow(origin);
      const bounds = new android.graphics.Rect(origin[0], origin[1], origin[0] + width, origin[1] + height);
      await copyPixels((listener, handler) => android.view.PixelCopy.request(window, bounds, bitmap, listener, handler));
    } else {
      view.draw(canvas);
    }

    // A SurfaceView is composed separately from the window. Fill its transparent region below the map UI.
    const surface = findMapSurface(view, !window);
    if (surface) {
      await drawMapSurface(surface, view, canvas);
    }

    const file = new android.util.AtomicFile(new java.io.File(destination));
    const stream = file.startWrite();
    try {
      if (!bitmap.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, stream)) {
        throw new Error('Unable to save the map screenshot.');
      }
      file.finishWrite(stream);
    } catch (error) {
      file.failWrite(stream);
      throw error;
    }
  } finally {
    bitmap.recycle();
  }
}

function getMapWindow(view: View): android.view.Window {
  // Fullscreen NativeScript modals use a dialog window instead of the activity window.
  for (let current: View = view; current; current = current.parent as View) {
    const dialogWindow = (current as View & { _dialogFragment?: androidx.fragment.app.DialogFragment })
      ._dialogFragment?.getDialog()?.getWindow();
    if (dialogWindow) {
      return dialogWindow;
    }
  }
  return view.getClosestWindow();
}

function findMapSurface(
  view: android.view.View,
  includeTextureView: boolean
): android.view.SurfaceView | android.view.TextureView | undefined {
  if (view.getVisibility() !== android.view.View.VISIBLE) {
    return;
  }
  if (view instanceof android.view.SurfaceView || (includeTextureView && view instanceof android.view.TextureView)) {
    return view;
  }
  if (view instanceof android.view.ViewGroup) {
    for (let index = 0; index < view.getChildCount(); index++) {
      const surface = findMapSurface(view.getChildAt(index), includeTextureView);
      if (surface) {
        return surface;
      }
    }
  }
}

async function drawMapSurface(
  surface: android.view.SurfaceView | android.view.TextureView,
  map: android.view.View,
  canvas: android.graphics.Canvas
): Promise<void> {
  const location = Array.create('int', 2);
  const mapLocation = Array.create('int', 2);
  surface.getLocationInWindow(location);
  map.getLocationInWindow(mapLocation);
  const surfaceView = surface instanceof android.view.SurfaceView;
  const bitmap = surfaceView
    ? android.graphics.Bitmap.createBitmap(surface.getWidth(), surface.getHeight(), android.graphics.Bitmap.Config.ARGB_8888)
    : surface.getBitmap();
  if (!bitmap) {
    throw new Error('The map has not finished drawing.');
  }
  try {
    if (surfaceView) {
      await copyPixels((listener, handler) => android.view.PixelCopy.request(surface, bitmap, listener, handler));
    }
    const paint = new android.graphics.Paint();
    paint.setXfermode(new android.graphics.PorterDuffXfermode(android.graphics.PorterDuff.Mode.DST_OVER));
    canvas.drawBitmap(bitmap, location[0] - mapLocation[0], location[1] - mapLocation[1], paint);
  } finally {
    bitmap.recycle();
  }
}

function copyPixels(
  request: (listener: android.view.PixelCopy.OnPixelCopyFinishedListener, handler: android.os.Handler) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const listener = new android.view.PixelCopy.OnPixelCopyFinishedListener({
      onPixelCopyFinished: (result) => {
        if (result === android.view.PixelCopy.SUCCESS) {
          resolve();
        } else {
          reject(new Error(`Unable to capture the map (${result}).`));
        }
      },
    });
    request(listener, new android.os.Handler(android.os.Looper.getMainLooper()));
  });
}
