// The parts of p5.js the site uses. See website/README.md to rebuild.
import p5 from 'p5/core';
import shape from 'p5/shape';
import color from 'p5/color';
import math from 'p5/math';

shape(p5);
color(p5);
math(p5);

// Shapes report themselves to p5's text descriptions if that module is loaded.
// These canvases are decoration and hidden from screen readers, so it isn't.
p5.prototype._addAccsOutput = () => false;
p5.disableFriendlyErrors = true;

export default p5;
