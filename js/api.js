// Kurzreferenz der SPIKE-3-Python-API: [Aufruf, Erklärung]
export const API = {
  runloop: {
    import: 'import runloop',
    items: [
      ['run(main())', 'Startet deine async-Funktion'],
      ['sleep_ms(1000)', 'Wartet (mit await)'],
      ['until(bedingung)', 'Wartet, bis die Funktion True liefert'],
    ],
  },
  port: { import: 'from hub import port', items: ['A', 'B', 'C', 'D', 'E', 'F'].map((p) => [p, `Anschluss ${p}`]) },
  motor: {
    import: 'import motor',
    items: [
      ['run(port.A, 500)', 'Dreht dauerhaft (Grad pro Sekunde)'],
      ['run_for_degrees(port.A, 360, 500)', 'Dreht um Grad'],
      ['run_for_time(port.A, 1000, 500)', 'Dreht für Millisekunden'],
      ['run_to_absolute_position(port.A, 0, 500)', 'Fährt eine absolute Position an'],
      ['run_to_relative_position(port.A, 0, 500)', 'Fährt eine relative Position an'],
      ['stop(port.A)', 'Hält an'],
      ['absolute_position(port.A)', 'Absolute Position'],
      ['relative_position(port.A)', 'Relative Position'],
      ['reset_relative_position(port.A, 0)', 'Setzt die relative Position'],
      ['velocity(port.A)', 'Aktuelle Geschwindigkeit'],
    ],
  },
  motor_pair: {
    import: 'import motor_pair',
    items: [
      ['pair(motor_pair.PAIR_1, port.A, port.B)', 'Koppelt zwei Motoren'],
      ['move(motor_pair.PAIR_1, 0, velocity=500)', 'Fährt mit Lenkung (-100 bis 100)'],
      ['move_for_degrees(motor_pair.PAIR_1, 360, 0)', 'Fährt um Grad'],
      ['move_for_time(motor_pair.PAIR_1, 1000, 0)', 'Fährt für Millisekunden'],
      ['move_tank(motor_pair.PAIR_1, 500, 500)', 'Links und rechts getrennt'],
      ['stop(motor_pair.PAIR_1)', 'Hält an'],
      ['unpair(motor_pair.PAIR_1)', 'Löst die Kopplung'],
    ],
  },
  light_matrix: {
    import: 'from hub import light_matrix',
    items: [
      ['write("Hallo")', 'Zeigt Lauftext (mit await)'],
      ['show_image(light_matrix.IMAGE_HAPPY)', 'Zeigt ein Bild'],
      ['set_pixel(2, 2, 100)', 'Setzt ein Pixel (x, y, Helligkeit)'],
      ['clear()', 'Schaltet alle Pixel aus'],
    ],
  },
  sound: {
    import: 'from hub import sound',
    items: [
      ['beep(440, 500)', 'Piepton (Frequenz, Millisekunden)'],
      ['stop()', 'Ton aus'],
      ['volume(50)', 'Lautstärke'],
    ],
  },
  button: {
    import: 'from hub import button',
    items: [
      ['pressed(button.LEFT)', 'Wie lange die linke Taste gedrückt ist'],
      ['pressed(button.RIGHT)', 'Wie lange die rechte Taste gedrückt ist'],
    ],
  },
  motion_sensor: {
    import: 'from hub import motion_sensor',
    items: [
      ['tilt_angles()', 'Neigung (yaw, pitch, roll) in Zehntelgrad'],
      ['reset_yaw(0)', 'Setzt die Drehung zurück'],
      ['acceleration(False)', 'Beschleunigung'],
      ['angular_velocity(False)', 'Drehrate'],
      ['up_face()', 'Welche Seite oben ist'],
      ['gesture()', 'Erkannte Geste'],
    ],
  },
  color_sensor: {
    import: 'import color_sensor',
    items: [
      ['color(port.C)', 'Erkannte Farbe'],
      ['reflection(port.C)', 'Reflexion in Prozent'],
      ['rgbi(port.C)', 'Rot, Grün, Blau, Intensität'],
    ],
  },
  color: {
    import: 'import color',
    items: ['BLACK', 'MAGENTA', 'PURPLE', 'BLUE', 'AZURE', 'TURQUOISE', 'GREEN', 'YELLOW', 'ORANGE', 'RED', 'WHITE']
      .map((c) => [c, 'Farbkonstante']),
  },
  distance_sensor: {
    import: 'import distance_sensor',
    items: [
      ['distance(port.D)', 'Abstand in mm, -1 = nichts erkannt'],
      ['set_pixel(port.D, 0, 0, 100)', 'Licht am Sensor'],
      ['clear(port.D)', 'Lichter aus'],
    ],
  },
  force_sensor: {
    import: 'import force_sensor',
    items: [
      ['force(port.E)', 'Kraft (0 bis 100)'],
      ['pressed(port.E)', 'Gedrückt?'],
    ],
  },
};
