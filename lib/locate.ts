/** أدق موقع خلال ثوانٍ: أول قراءة من الجوال غالباً تقريبية، فننتظر أحسن منها. */
export function locate(goodEnough = 40, wait = 8000): Promise<GeolocationCoordinates> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("هذا المتصفح ما يدعم تحديد الموقع."));
    let best: GeolocationCoordinates | undefined;
    const finish = (error?: GeolocationPositionError) => {
      navigator.geolocation.clearWatch(watch);
      clearTimeout(timer);
      clearTimeout(limit);
      if (best) return resolve(best);
      reject(
        new Error(
          error?.code === 1
            ? "الموقع مقفل. اسمح به لجازة من إعدادات الجوال أو المتصفح، ثم اضغط مرة ثانية."
            : "ما قدرنا نحدد موقعك. فعّل خدمة الموقع في الجوال وجرّب مرة ثانية.",
        ),
      );
    };
    const timer = setTimeout(() => best && finish(), wait);
    const limit = setTimeout(finish, 20_000);
    const watch = navigator.geolocation.watchPosition(
      ({ coords }) => {
        if (!best || coords.accuracy < best.accuracy) best = coords;
        if (best.accuracy <= goodEnough) finish();
      },
      (e) => (e.code === 1 || best) && finish(e),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 18_000 },
    );
  });
}
