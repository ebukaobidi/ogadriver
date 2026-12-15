<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\Auth\GoogleAuthController;

// Serve the frontend index.html on root (SPA) with no-cache headers
Route::get('/', function () {
    return response(file_get_contents(public_path('index.html')), 200)
        ->header('Content-Type', 'text/html; charset=UTF-8')
        ->header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')
        ->header('Pragma', 'no-cache');
});

// Named login fallback for Laravel auth middleware
Route::get('/login', function () {
    if (request()->expectsJson()) {
        return response()->json(['message' => 'Unauthenticated.'], 401);
    }
    return redirect('/');
})->name('login');

// Google OAuth Routes
Route::get('/auth/google', [GoogleAuthController::class, 'redirect']);
Route::get('/auth/google/callback', [GoogleAuthController::class, 'callback']);
Route::post('/auth/logout', [GoogleAuthController::class, 'logout']);

// Failsafe Storage Fallback for cPanel shared hosting symlink issues
Route::get('/storage/{path}', function ($path) {
    $fullPath = storage_path('app/public/' . $path);
    
    if (!file_exists($fullPath)) {
        abort(404);
    }
    
    $file = file_get_contents($fullPath);
    $type = mime_content_type($fullPath);
    
    return response($file, 200)->header('Content-Type', $type);
})->where('path', '.*');

// Direct App APK Download Routes
Route::get('/download', function () {
    return redirect('/download/partner');
});

Route::get('/download/partner', function () {
    $candidates = [
        public_path('downloads/OgaDriver-Partner.apk'),
        public_path('downloads/ogadriver-partner.apk'),
    ];
    foreach ($candidates as $apkPath) {
        if (file_exists($apkPath)) {
            return response()->download($apkPath, 'OgaDriver-Partner.apk', [
                'Content-Type' => 'application/vnd.android.package-archive',
                'Content-Disposition' => 'attachment; filename="OgaDriver-Partner.apk"',
                'Cache-Control' => 'no-store, no-cache, must-revalidate, max-age=0',
            ]);
        }
    }
    return redirect('/');
});

Route::get('/download/hirer', function () {
    $candidates = [
        public_path('downloads/OgaDriver-Hirer.apk'),
        public_path('downloads/ogadriver-hirer.apk'),
    ];
    foreach ($candidates as $apkPath) {
        if (file_exists($apkPath)) {
            return response()->download($apkPath, 'OgaDriver-RideHire.apk', [
                'Content-Type' => 'application/vnd.android.package-archive',
                'Content-Disposition' => 'attachment; filename="OgaDriver-RideHire.apk"',
                'Cache-Control' => 'no-store, no-cache, must-revalidate, max-age=0',
            ]);
        }
    }
    return redirect('/');
});

Route::get('/guarantor-form', function () {
    $pdfPath = public_path('downloads/OgaDriver_Guarantor_Form.pdf');
    if (file_exists($pdfPath)) {
        return response()->file($pdfPath, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'inline; filename="OgaDriver_Guarantor_Form.pdf"',
        ]);
    }
    return redirect('/downloads/OgaDriver_Guarantor_Form.pdf');
});

Route::get('/downloads/{filename}', function ($filename) {
    $path = public_path('downloads/' . $filename);
    if (!file_exists($path)) {
        $path = '/var/www/' . $filename;
    }
    if (file_exists($path)) {
        $ext = strtolower(pathinfo($filename, PATHINFO_EXTENSION));
        $mime = $ext === 'pdf' ? 'application/pdf' : 'application/vnd.android.package-archive';
        $disposition = $ext === 'pdf' ? 'inline; filename="' . $filename . '"' : 'attachment; filename="' . $filename . '"';
        return response()->download($path, $filename, [
            'Content-Type' => $mime,
            'Content-Disposition' => $disposition,
            'Cache-Control' => 'no-store, no-cache, must-revalidate, max-age=0',
        ]);
    }
    abort(404);
});

// Account Deletion & Privacy Compliance (Google Play & App Store Compliance URL)
Route::view('/privacy', 'privacy');
Route::view('/terms', 'terms');
Route::get('/delete-account', [\App\Http\Controllers\Auth\LoginController::class, 'showDeleteAccountPage']);
Route::post('/delete-account-request', [\App\Http\Controllers\Auth\LoginController::class, 'submitWebDeleteRequest']);

// SPA Catch-all Route
Route::fallback(function () {
    return response(file_get_contents(public_path('index.html')), 200)
        ->header('Content-Type', 'text/html; charset=UTF-8')
        ->header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')
        ->header('Pragma', 'no-cache');
});
