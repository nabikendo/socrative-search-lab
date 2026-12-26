package br.com.atlas.provas;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import org.json.JSONObject;
import org.junit.Test;

public class PaletteTest {
    @Test public void coresEmJson() throws Exception {
        JSONObject roles = Palette.roles(Palette.LIGHT);
        assertEquals(Palette.ROLES.length, roles.length());
        assertEquals("#1159ad", roles.getString("primary"));
        assertEquals("#b9cbe2", roles.getString("outline-variant"));
    }

    @Test public void mistura() {
        assertEquals(0xFF000000, Palette.mix(0xFF000000, 0xFFFFFFFF, 0));
        assertEquals(0xFFFFFFFF, Palette.mix(0xFF000000, 0xFFFFFFFF, 1));
        assertEquals(0xFF804020, Palette.mix(0xFF000000, 0xFFFF8040, 0.5f));
    }

    /** Texto e fundo de cada par precisam de contraste 4,5:1 nas cores próprias do Atlas. */
    @Test public void contraste() {
        for (int[] colors : new int[][] {Palette.LIGHT, Palette.DARK}) {
            for (int[] pair : new int[][] {{0, 1}, {2, 3}, {4, 5}, {6, 7}, {12, 8}, {12, 9}, {13, 8}, {13, 9}, {0, 8}, {0, 9}}) {
                double ratio = contrast(colors[pair[0]], colors[pair[1]]);
                assertTrue(Palette.ROLES[pair[0]] + " com " + Palette.ROLES[pair[1]] + ": " + ratio, ratio >= 4.5);
            }
        }
    }

    private static double contrast(int a, int b) {
        double x = luminance(a);
        double y = luminance(b);
        return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
    }

    private static double luminance(int color) {
        double sum = 0;
        double[] weights = {0.2126, 0.7152, 0.0722};
        for (int i = 0; i < 3; i++) {
            double c = ((color >> (16 - 8 * i)) & 0xFF) / 255.0;
            sum += weights[i] * (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
        }
        return sum;
    }
}
