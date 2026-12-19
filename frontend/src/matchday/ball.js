// Orthographic projection of the six rows of thread around a cricket ball.
// Work in ball radii so the same drawing scales to any display density.
function project(latitude, longitude, tilt) {
  const radius = Math.cos(latitude);
  const y = Math.sin(latitude);
  const z = radius * Math.sin(longitude);
  return [
    radius * Math.cos(longitude),
    y * Math.cos(tilt) - z * Math.sin(tilt),
    y * Math.sin(tilt) + z * Math.cos(tilt),
  ];
}

function stitch(ctx, latitude, longitude, tilt) {
  const [x, y, depth] = project(latitude, longitude, tilt);
  if (depth < 0) return;
  const [endX, endY] = project(latitude + 0.009, longitude + 0.054, tilt);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(endX, endY);
  ctx.lineWidth = 0.029;
  ctx.strokeStyle = "#410910";
  ctx.stroke();
  ctx.lineWidth = 0.017;
  ctx.strokeStyle = "hsl(39 58% " + (43 + depth * 48) + "%)";
  ctx.stroke();
}

function leather(size) {
  const surface = document.createElement("canvas");
  surface.width = surface.height = size;
  const ctx = surface.getContext("2d");
  const r = size / 2;
  ctx.translate(r, r);
  ctx.scale(r, r);
  const light = ctx.createRadialGradient(-0.43, -0.55, 0, -0.18, -0.17, 1.25);
  for (const [offset, color] of [
    [0, "#ffb3a0"],
    [0.12, "#ff5446"],
    [0.35, "#e51426"],
    [0.6, "#a2051e"],
    [0.81, "#48081b"],
    [0.92, "#250d17"],
    [1, "#ec5440"],
  ])
    light.addColorStop(offset, color);
  ctx.fillStyle = light;
  ctx.fillRect(-1, -1, 2, 2);
  // Bake the grain once. No pixel reads during animation.
  const pixels = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const grain = (Math.random() - 0.5) * 26;
    for (let channel = 0; channel < 3; channel++) pixels.data[i + channel] += grain;
  }
  ctx.putImageData(pixels, 0, 0);
  return surface;
}

export function createBall(canvas) {
  const ctx = canvas.getContext("2d");
  const radius = canvas.width / 2;
  const surface = leather(canvas.width);
  ctx.setTransform(radius, 0, 0, radius, radius, radius);
  ctx.lineCap = "round";
  return (angle, tilt) => {
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(surface, -1, -1, 2, 2);
    ctx.rotate(angle);
    ctx.beginPath();
    for (let i = 0; i <= 100; i++) {
      const [x, y] = project(0, (i * Math.PI) / 100, tilt);
      ctx.lineTo(x, y);
    }
    ctx.lineWidth = 0.26 * Math.cos(tilt);
    ctx.strokeStyle = "#40031555";
    ctx.stroke();
    ctx.lineWidth = 0.022;
    ctx.strokeStyle = "#410613";
    ctx.stroke();
    for (let row of [-3, -2, -1, 1, 2, 3]) {
      for (let i = -2; i <= 42; i++) {
        stitch(ctx, row * 0.036, ((i + (row % 2) / 2) * Math.PI) / 40, tilt);
      }
    }
    ctx.restore();
  };
}
