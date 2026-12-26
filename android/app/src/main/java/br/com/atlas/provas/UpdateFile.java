package br.com.atlas.provas;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;

/** Entrega ao instalador do Android, e só a ele, o arquivo da versão nova que o app baixou. Só leitura, um único arquivo. */
public class UpdateFile extends ContentProvider {
    static final String AUTHORITY = "br.com.atlas.provas.atualizacao";
    static final String TYPE = "application/vnd.android.package-archive";

    static Uri uri(String version) { return Uri.parse("content://" + AUTHORITY + "/Atlas-Android-" + version + ".apk"); }

    private File file(Uri uri) throws FileNotFoundException {
        Context context = getContext();
        File ready = context == null ? null : AppUpdate.ready(context);
        if (ready == null || !ready.getName().equals(uri.getLastPathSegment())) throw new FileNotFoundException();
        return ready;
    }

    @Override public boolean onCreate() { return true; }

    @Override public String getType(Uri uri) { return TYPE; }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        if (!"r".equals(mode)) throw new FileNotFoundException();
        return ParcelFileDescriptor.open(file(uri), ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override
    public Cursor query(Uri uri, String[] projection, String selection, String[] args, String order) {
        MatrixCursor cursor = new MatrixCursor(new String[] {OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE});
        try {
            File file = file(uri);
            cursor.addRow(new Object[] {file.getName(), file.length()});
        } catch (FileNotFoundException none) { /* sem linhas */ }
        return cursor;
    }

    @Override public Uri insert(Uri uri, ContentValues values) { return null; }
    @Override public int delete(Uri uri, String selection, String[] args) { return 0; }
    @Override public int update(Uri uri, ContentValues values, String selection, String[] args) { return 0; }
}
