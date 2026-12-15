<?php

namespace App\Http\Controllers;

use App\Models\VehicleInspection;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class InspectionController extends Controller
{
    /**
     * List inspections (Admin or Driver).
     */
    public function index(Request $request)
    {
        $user = Auth::user();
        $query = VehicleInspection::with(['driver.user', 'driver.vehicle']);

        if ($user && $user->driver) {
            $query->where('driver_id', $user->driver->id);
        }

        if ($request->filled('status') && $request->status !== 'all') {
            $query->where('status', $request->status);
        }

        $inspections = $query->orderBy('created_at', 'desc')->paginate(15);

        return response()->json([
            'success' => true,
            'data' => $inspections,
        ]);
    }

    /**
     * Submit vehicle inspection from driver mobile app.
     */
    public function store(Request $request)
    {
        $request->validate([
            'placement_id' => 'nullable|exists:jobs,id',
            'checklist' => 'required|array',
            'photos.*' => 'nullable|image|max:5120' // Max 5MB per photo
        ]);

        $user = Auth::user();
        if (!$user || !$user->driver) {
            return response()->json(['error' => 'Unauthorized'], 403);
        }

        $photoPaths = [];
        if ($request->hasFile('photos')) {
            foreach ($request->file('photos') as $photo) {
                $path = $photo->store('inspections', 'public');
                $photoPaths[] = $path;
            }
        } elseif ($request->filled('photo_urls')) {
            $photoPaths = (array) $request->input('photo_urls');
        }

        $inspection = VehicleInspection::create([
            'driver_id' => $user->driver->id,
            'placement_id' => $request->placement_id,
            'checklist' => $request->checklist,
            'photos' => $photoPaths,
            'notes' => $request->notes,
            'status' => 'submitted'
        ]);

        return response()->json([
            'message' => 'Inspection logged successfully.',
            'inspection' => $inspection
        ], 201);
    }

    /**
     * Show detailed inspection.
     */
    public function show($id)
    {
        $inspection = VehicleInspection::with(['driver.user', 'driver.vehicle'])->findOrFail($id);

        return response()->json([
            'success' => true,
            'data' => $inspection,
        ]);
    }

    /**
     * Approve, certify or reject an inspection (Admin).
     */
    public function updateStatus(Request $request, $id)
    {
        $request->validate([
            'status' => 'required|in:passed,failed,requires_repair,certified',
            'admin_notes' => 'nullable|string|max:1000',
        ]);

        $inspection = VehicleInspection::findOrFail($id);
        $inspection->status = $request->status;
        if ($request->filled('admin_notes')) {
            $inspection->notes = ($inspection->notes ? $inspection->notes . "\n" : "") . "Admin: " . $request->admin_notes;
        }
        $inspection->save();

        return response()->json([
            'success' => true,
            'message' => "Inspection status updated to {$request->status}.",
            'data' => $inspection,
        ]);
    }
}
